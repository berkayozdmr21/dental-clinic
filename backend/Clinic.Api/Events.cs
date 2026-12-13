using System.Collections.Concurrent;
using System.Threading.Channels;

namespace Clinic.Api;

/// <summary>"Veri değişti" sinyalini açık olan web ve mobil ekranlara iletir.</summary>
public class ClinicEvents
{
    private readonly ConcurrentDictionary<Guid, Channel<string>> _subscribers = new();

    public void Publish(string topic = "changed")
    {
        foreach (var channel in _subscribers.Values) channel.Writer.TryWrite(topic);
    }

    public async Task StreamAsync(HttpContext http, CancellationToken stopping)
    {
        var id = Guid.NewGuid();
        var channel = Channel.CreateBounded<string>(new BoundedChannelOptions(8) { FullMode = BoundedChannelFullMode.DropOldest });
        _subscribers[id] = channel;
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(http.RequestAborted, stopping);
        try
        {
            http.Response.ContentType = "text/event-stream";
            http.Response.Headers.CacheControl = "no-cache";
            await Send(": connected\n\n");
            while (!cts.IsCancellationRequested)
            {
                using var beat = CancellationTokenSource.CreateLinkedTokenSource(cts.Token);
                beat.CancelAfter(TimeSpan.FromSeconds(15));
                try
                {
                    var topic = await channel.Reader.ReadAsync(beat.Token);
                    await Send($"data: {topic}\n\n");
                }
                catch (OperationCanceledException) when (!cts.IsCancellationRequested)
                {
                    await Send(": ping\n\n");
                }
            }
        }
        catch (OperationCanceledException) { }
        finally
        {
            _subscribers.TryRemove(id, out _);
        }

        async Task Send(string text)
        {
            await http.Response.WriteAsync(text, cts.Token);
            await http.Response.Body.FlushAsync(cts.Token);
        }
    }
}
