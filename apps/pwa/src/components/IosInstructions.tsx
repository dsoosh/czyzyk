/** Adding the app to the iPhone home screen. Web Push on iPhone works only from there. */
export function IosInstructions({ purpose = "push" }: { purpose?: "push" | "install" }) {
  return (
    <div role="note" aria-label="Instrukcja dla iPhone'a" className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-semibold">
        {purpose === "push"
          ? "Na iPhonie powiadomienia działają tylko z aplikacji na ekranie początkowym."
          : "Na iPhonie dodaj Czyżyka do ekranu początkowego w trzech krokach."}
      </p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>
          Stuknij <strong>Udostępnij</strong> (kwadrat ze strzałką) na dole Safari.
        </li>
        <li>
          Wybierz <strong>Do ekranu początkowego</strong> i potwierdź.
        </li>
        <li>{purpose === "push" ? "Otwórz Czyżyka z nowej ikony i włącz powiadomienia." : "Otwórz Czyżyka z nowej ikony."}</li>
      </ol>
    </div>
  );
}
