import { sanitizeNewsHtml } from "../../utils/sanitizeHtml";

/** A text from the old site, where they were written as HTML. */
const HtmlText = ({ html }: { html: string }) => (
  <div
    className="hressgame-text"
    // skipcq: JS-0440 -- the text is sanitized
    dangerouslySetInnerHTML={{ __html: sanitizeNewsHtml(html) }}
  />
);

export default HtmlText;
