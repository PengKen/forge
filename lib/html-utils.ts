export const extractHtml = (text: string) => {
  const fenced = text.match(/```html\s*([\s\S]*?)(?:```|$)/i);
  if (fenced?.[1]) return fenced[1].trim();
  const document = text.match(/(<!doctype html[\s\S]*)/i);
  return document?.[1]?.replace(/```[\s]*$/, "").trim() || text.trim();
};
