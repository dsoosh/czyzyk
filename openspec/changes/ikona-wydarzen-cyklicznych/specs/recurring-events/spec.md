# recurring-events

## ADDED Requirements

### Requirement: Ikona wydarzenia cyklicznego
Przy tytule wydarzenia cyklicznego w kalendarzu, na ekranie „Dziś” i w szczegółach wydarzenia SHALL być widoczna ikona 🔁. Ikona MUST mieć etykietę „wydarzenie cykliczne” dostępną dla czytników ekranu i podpowiedź z opisem powtarzania. Wydarzenie jednorazowe MUST NOT mieć tej ikony.

#### Scenario: Basen i wycieczka
- **WHEN** w kalendarzu są basen powtarzany we wtorki i jednorazowa wycieczka
- **THEN** przy tytule basenu jest ikona 🔁 z podpowiedzią „co wt”, a przy wycieczce jej nie ma
