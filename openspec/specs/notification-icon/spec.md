# notification-icon Specification

## Purpose
Powiadomienie z Czyżyka da się rozpoznać po ikonie już w pasku stanu telefonu.

## Requirements

### Requirement: Mała ikona powiadomienia
Powiadomienia push SHALL mieć małą ikonę w postaci jednokolorowej sylwetki czyżyka na przezroczystym tle, osobną od kolorowej ikony powiadomienia. Mała ikona MUST NOT mieć pełnego tła.

#### Scenario: Powiadomienie na Androidzie
- **WHEN** na telefon z Androidem przychodzi powiadomienie z Czyżyka
- **THEN** w pasku stanu i nagłówku powiadomienia widać sylwetkę czyżyka, a nie biały kwadrat

#### Scenario: Aktualizacja aplikacji
- **WHEN** aplikacja zaktualizuje się do wersji ze zmienioną obsługą powiadomień
- **THEN** kolejne powiadomienie używa nowej obsługi, także gdy stary plik jest w pamięci podręcznej przeglądarki
