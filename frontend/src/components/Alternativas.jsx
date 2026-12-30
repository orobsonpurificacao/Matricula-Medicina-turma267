// Lista de alternativas clicáveis. `gabarito` (índice) só existe depois de responder.
export default function Alternativas({ opcoes, escolhida, gabarito, aoEscolher }) {
  const respondida = gabarito != null
  return (
    <div className="mt-4 flex flex-col gap-2">
      {opcoes.map((texto, i) => {
        let cor = "border-slate-200 bg-white hover:border-orange-300"
        if (respondida && i === gabarito) cor = "border-emerald-400 bg-emerald-50"
        else if (respondida && i === escolhida) cor = "border-red-400 bg-red-50"
        else if (i === escolhida) cor = "border-orange-500 bg-orange-50"
        return (
          <button key={i} type="button" disabled={respondida} aria-pressed={i === escolhida} onClick={() => aoEscolher(i)}
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm leading-6 transition ${cor}`}>
            <span className="font-bold">{"ABCDE"[i]}</span>
            <span className="min-w-0 flex-1 whitespace-pre-line">{texto}</span>
            {respondida && i === gabarito && <span className="text-xs font-semibold text-emerald-800">Correta</span>}
            {respondida && i === escolhida && i !== gabarito && <span className="text-xs font-semibold text-red-800">Sua resposta</span>}
          </button>
        )
      })}
    </div>
  )
}

export function EditorAlternativas({ alternativas, correta, nome, aoMudar }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium text-slate-700">Alternativas (marque a correta)</legend>
      {alternativas.map((texto, i) => (
        <div key={i} className="flex items-center gap-2">
          <input type="radio" name={nome} checked={correta === i} aria-label={`Alternativa ${"ABCDE"[i]} é a correta`}
            onChange={() => aoMudar(alternativas, i)} className="h-5 w-5 accent-orange-500" />
          <textarea rows={1} value={texto} aria-label={`Texto da alternativa ${"ABCDE"[i]}`} placeholder={`Alternativa ${"ABCDE"[i]}`}
            onChange={(e) => aoMudar(alternativas.map((a, j) => (j === i ? e.target.value : a)), correta)}
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:bg-white" />
          {alternativas.length > 2 && (
            <button type="button" aria-label={`Remover alternativa ${"ABCDE"[i]}`} className="px-2 py-1 text-slate-500 hover:text-red-700"
              onClick={() => aoMudar(alternativas.filter((_, j) => j !== i), correta > i ? correta - 1 : Math.min(correta, alternativas.length - 2))}>
              ✕
            </button>
          )}
        </div>
      ))}
      {alternativas.length < 5 && (
        <button type="button" onClick={() => aoMudar([...alternativas, ""], correta)}
          className="self-start text-sm font-semibold text-orange-700 underline">Adicionar alternativa</button>
      )}
    </fieldset>
  )
}
