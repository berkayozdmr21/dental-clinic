import 'package:flutter/material.dart';

/// Web sitesiyle aynı renk ve yazı dili.
abstract final class C {
  static const ink = Color(0xFF08282B);
  static const ink2 = Color(0xFF15454A);
  static const porcelain = Color(0xFFF2F5F1);
  static const lime = Color(0xFFD4F26A);
  static const teal = Color(0xFF0E6F66);
  static const muted = Color(0xFF4F6668);
  static const soft = Color(0xFFB9CFCB);
  static const line = Color(0xFFD5E0DB);
  static const danger = Color(0xFFA63C1B);
}

TextStyle display(double size, {Color color = C.ink}) => TextStyle(
    fontFamily: 'Bricolage', fontWeight: FontWeight.w700, fontSize: size, height: 1.05, letterSpacing: -0.5, color: color);

ThemeData buildTheme() {
  final base = ThemeData(
    useMaterial3: true,
    fontFamily: 'Figtree',
    scaffoldBackgroundColor: C.porcelain,
    colorScheme: ColorScheme.fromSeed(seedColor: C.teal, primary: C.ink, surface: C.porcelain, error: C.danger),
  );
  return base.copyWith(
    textTheme: base.textTheme.apply(bodyColor: C.ink, displayColor: C.ink),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: C.ink,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(56),
        textStyle: const TextStyle(fontFamily: 'Figtree', fontWeight: FontWeight.w600, fontSize: 17),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: const BorderSide(color: C.line)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: const BorderSide(color: C.line)),
    ),
    navigationBarTheme: const NavigationBarThemeData(backgroundColor: Colors.white, indicatorColor: C.lime),
  );
}
