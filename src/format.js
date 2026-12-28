/** 123456 becomes "1,234.56 EUR". */
export function money(cents) {
  return `${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;
}
