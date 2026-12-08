import { useRef, useState } from 'react'
import { dateBr, localDateOf } from '../domain/finance'
import { confirmDelete } from './confirm'
import { useFinance } from './finance-context'

import { ImportDrawer } from './ImportDrawer'
import { EmptyCta, type Ctx } from './shared'
import { Triage } from './Triage'

export function Statements({ data, ym, canEdit, notify, reload, goto }: Ctx) {
  const fin = useFinance()
  const contas = data.accounts.filter((a) => a.kind === 'conta' && !a.archived_at)
  const [accountId, setAccountId] = useState(contas[0]?.id ?? '')
  const [drag, setDrag] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importer, setImporter] = useState<{ file?: File; text?: string } | null>(null)
  const file = useRef<HTMLInputElement>(null)

  const account = contas.find((a) => a.id === accountId) ?? contas[0]
  const accountImports = data.imports.filter((i) => i.account_id === account?.id)
  const lines = data.lines.filter((l) => l.account_id === account?.id)

  if (!contas.length)
    return (
      <EmptyCta
        title="Cadastre uma conta corrente primeiro"
        text="A conciliação compara o extrato do banco com os lançamentos de uma conta. Cadastre a conta em Cadastros e volte aqui."
        action={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => goto('cadastros')}>
            Ir para Cadastros
          </button>
        }
      />
    )

  async function handleFile(f: File | undefined) {
    if (!f || !account) return
    if (/\.(pdf|png|jpe?g|webp)$/i.test(f.name)) {
      setImporter({ file: f })
      if (file.current) file.current.value = ''
      return
    }
    setImporting(true)
    try {
      const parsed = await fin.parseStatementFile(f)
      const { added, skipped, auto } = await fin.importStatementWithRules(account.id, f.name, parsed)
      notify(
        'ok',
        added
          ? `${added} transaç${added === 1 ? 'ão importada' : 'ões importadas'}${skipped ? ` (${skipped} já estavam no sistema)` : ''}${auto ? `. ${auto} já aprovada${auto === 1 ? '' : 's'} pelas suas regras` : ''}.`
          : 'Todas as transações deste arquivo já estavam importadas.',
      )
      reload()
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Não foi possível importar o extrato.')
    } finally {
      setImporting(false)
      if (file.current) file.current.value = ''
    }
  }

  return (
    <>
      <section className="fin-sources">
        {contas.map((a) => {
          const imp = data.imports.find((i) => i.account_id === a.id)
          const pending = data.lines.filter((l) => l.account_id === a.id && l.status === 'pendente').length
          return (
            <button
              key={a.id}
              type="button"
              className={`fin-source ${a.id === account?.id ? 'is-sel' : ''}`}
              onClick={() => setAccountId(a.id)}
              aria-pressed={a.id === account?.id}
            >
              <span className="fin-source-top">
                <small>CONTA CORRENTE</small>
                <span className={`fin-pill ${pending ? 'fin-pill--warn' : 'fin-pill--ok'}`}>
                  {pending
                    ? `${pending} pendente${pending === 1 ? '' : 's'}`
                    : imp
                      ? 'Em dia'
                      : 'Sem extrato'}
                </span>
              </span>
              <b>{a.name}</b>
              <small>
                {imp
                  ? `Último extrato: ${dateBr(localDateOf(imp.created_at))} · ${imp.filename}`
                  : 'Nenhum extrato importado'}
              </small>
            </button>
          )
        })}
      </section>

      {canEdit ? (
        <div
          className={`fin-drop ${drag ? 'is-drag' : ''} ${importing ? 'is-busy' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => file.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && file.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            void handleFile(e.dataTransfer.files[0])
          }}
          onPaste={(e) => {
            // Ctrl/⌘+V sobre a área: print copiado ou texto do extrato vão direto para a conferência.
            const img = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'))
            const text = e.clipboardData.getData('text')
            if (img) {
              e.preventDefault()
              setImporter({ file: img })
            } else if (text.trim()) {
              e.preventDefault()
              setImporter({ text })
            }
          }}
        >
          <h3>{importing ? 'Importando…' : `Arraste o extrato de ${account?.name}`}</h3>
          <p>
            OFX (recomendado), CSV, PDF, print ou texto colado (Ctrl/⌘+V aqui) · as transações são casadas com
            os lançamentos pelo valor e pela data, e nada é confirmado sem você ver.
          </p>
          <input
            ref={file}
            type="file"
            accept=".ofx,.csv,.txt,.pdf,image/*"
            hidden
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </div>
      ) : (
        <p className="af-note">Você só pode visualizar. Quem edita Finanças importa os extratos.</p>
      )}
      {canEdit && account && (
        <p className="fin-paste-link">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setImporter({})}>
            Colar texto ou print do extrato
          </button>
          <span className="af-hint">
            {' '}
            Copie as movimentações do app ou site do banco e cole; você confere as linhas antes de importar.
          </span>
        </p>
      )}

      {lines.length === 0 ? (
        <p className="muted fin-empty-line">Nenhuma transação importada para {account?.name} ainda.</p>
      ) : (
        account && <Triage account={account} ym={ym} {...{ data, canEdit, notify, reload, goto }} />
      )}
      {importer && account && (
        <ImportDrawer
          mode="conta"
          account={account}
          initialFile={importer.file}
          initialText={importer.text}
          data={data}
          notify={notify}
          reload={reload}
          goto={goto}
          onClose={() => setImporter(null)}
        />
      )}
      {accountImports.length > 0 && (
        <details className="fin-imports">
          <summary>Arquivos importados ({accountImports.length})</summary>
          <ul>
            {accountImports.map((i) => {
              const mine = data.lines.filter((l) => l.import_id === i.id)
              const done = mine.filter((l) => l.status === 'conciliado').length
              return (
                <li key={i.id}>
                  <span>
                    <b>{i.filename}</b> · {dateBr(localDateOf(i.created_at))} · {mine.length} transaç
                    {mine.length === 1 ? 'ão' : 'ões'}
                    {done > 0 && ` (${done} conciliada${done === 1 ? '' : 's'})`}
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      className="link-button danger"
                      onClick={async () => {
                        if (
                          !confirmDelete(
                            `a importação “${i.filename}” com todas as ${mine.length} transações${done ? ` (os ${done} lançamentos já conciliados continuam)` : ''}`,
                          )
                        )
                          return
                        try {
                          await fin.deleteStatementImport(i.id)
                          await reload()
                          notify('ok', 'Importação apagada.')
                        } catch (e) {
                          notify('error', e instanceof Error ? e.message : 'Não foi possível apagar.')
                        }
                      }}
                    >
                      Apagar importação
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </details>
      )}
    </>
  )
}
