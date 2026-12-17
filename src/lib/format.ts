/** US display formats: MM/DD/YYYY, 12-hour clock, US dollars. */
import { format, isValid, parseISO } from 'date-fns';

const date = (v: string | Date) => (typeof v === 'string' ? parseISO(v) : v);
const show = (v: string | Date, pattern: string) => (isValid(date(v)) ? format(date(v), pattern) : '');

export const formatDate = (v: string | Date) => show(v, 'MM/dd/yyyy');
export const formatTime = (v: string | Date) => show(v, 'h:mm a');
export const formatDateTime = (v: string | Date) => show(v, 'EEE, MM/dd · h:mm a');
export const formatMoney = (amount: number, currency = 'USD') =>
  currency === 'USD' ? `$${amount.toFixed(amount % 1 ? 2 : 0)}` : `${amount.toFixed(2)} ${currency}`;
