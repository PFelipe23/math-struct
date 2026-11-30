import { useEffect, useState } from "react";
import type { DraftCatalog } from "../core/drafts";

export function DraftRecovery({
  catalog,
  onRecover,
  onClose,
}: {
  catalog: DraftCatalog;
  onRecover: (id: number) => Promise<void>;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<number | null>(
    catalog.revisions[0]?.id ?? null,
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (!catalog.revisions.some((r) => r.id === selected))
      setSelected(catalog.revisions[0]?.id ?? null);
  }, [catalog, selected]);
  const date = (time: number) => new Date(time).toLocaleString("pt-BR");
  return (
    <section className="draft-recovery" aria-label="Recuperação de rascunhos">
      <div className="draft-recovery-title">
        <strong>Rascunhos locais e revisões anteriores</strong>
        <button aria-label="Fechar recuperação de rascunhos" onClick={onClose}>
          ×
        </button>
      </div>
      <p>
        Na inicialização, a última revisão válida é usada como ponto de partida.
        Escolha outra revisão para recuperar. Rascunhos automáticos não
        substituem o arquivo salvo explicitamente.
      </p>
      {catalog.revisions.length ? (
        <div
          className="draft-revisions"
          role="radiogroup"
          aria-label="Revisões disponíveis"
        >
          {catalog.revisions.map((r) => {
            const saved = catalog.documents.find(
              (d) => d.documentId === r.documentId,
            )?.savedAt;
            return (
              <label key={r.id}>
                <input
                  type="radio"
                  name="draft-revision"
                  value={r.id}
                  checked={selected === r.id}
                  onChange={() => setSelected(r.id)}
                />
                <span>
                  <b>{r.title}</b> · {date(r.createdAt)} ·{" "}
                  {(r.bytes / 1024).toLocaleString("pt-BR", {
                    maximumFractionDigits: 1,
                  })}{" "}
                  KiB · revisão {r.id}
                  <small>
                    {r.conflict
                      ? "Revisão concorrente de outra janela"
                      : r.source === "legacy"
                        ? "Rascunho antigo importado"
                        : "Rascunho automático"}
                    {saved
                      ? " · Último salvamento de arquivo: " + date(saved)
                      : " · Sem salvamento de arquivo registrado"}
                  </small>
                </span>
              </label>
            );
          })}
        </div>
      ) : (
        <p>Nenhum rascunho disponível neste dispositivo.</p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="draft-recovery-actions">
        <button
          disabled={selected === null || busy}
          onClick={async () => {
            if (selected === null) return;
            setBusy(true);
            setError("");
            try {
              await onRecover(selected);
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Recuperar revisão selecionada
        </button>
        <button onClick={onClose}>Continuar com a memória atual</button>
      </div>
    </section>
  );
}
