export const TABLE_CSV_TEMPLATE_FILENAME = "My Table.csv";
export const TABLE_CSV_TEMPLATE = "text,weight\n";

export function tableCsvTemplateHref(): string {
  return `data:text/csv;charset=utf-8,${encodeURIComponent(TABLE_CSV_TEMPLATE)}`;
}
