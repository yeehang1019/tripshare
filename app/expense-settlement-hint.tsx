import type {Expense,calculate} from '@/lib/ledger';
import {trNow} from './space-lang';
import type {BillSettlement} from '@/lib/settlement-display';
import {trNow as tr} from './space-lang';
import {expenseSettlementExplanation} from '@/lib/expense-presentation';
export default function ExpenseSettlementHint({bill,result,rows,onReview}:{bill:Expense;result:ReturnType<typeof calculate>;rows:BillSettlement[];onReview?:()=>void}){
 const info=expenseSettlementExplanation(bill,result,rows);
 return <details className="expense-settlement-hint"><summary>{trNow(info.title)}</summary><p>{trNow(info.reason)}</p>{!result.settlementReady&&onReview&&<button type="button" className="text-button" onClick={onReview}>{tr('Review business payment')}</button>}</details>;
}
