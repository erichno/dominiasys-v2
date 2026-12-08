// API pública de Finanças. Outras features e o App só importam por aqui.
//
// Caixa da empresa trazido do módulo Finanças do projeto de referência: lançamentos (contas e cartões),
// extratos com conciliação (OFX, CSV, PDF, prints com IA, regras automáticas), fundos e reservas, metas,
// custos fixos/variáveis e balanço do ano com análise por IA. Entra no painel pelo manifest (menu, rota e
// blocos do início). A IA passa pela Central de IA (usos financas.classificar, financas.analise, financas.leitura).
import './presentation/finance.css'

export { FinanceProvider } from './presentation/FinanceProvider'
export { financeManifest } from './manifest'
export type { FinanceApi } from './application/finance-api'
