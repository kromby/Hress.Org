import { Link } from "react-router-dom";

interface PagerProps {
  page: number;
  pageSize: number;
  total?: number;
  // The address of a page.
  href: (page: number) => string;
}

const PagerLink = ({ text, to }: { text: string; to?: string }) => (
  <li>
    {to ? (
      <Link
        to={to}
        className="button large"
        onClick={() => window.scrollTo(0, 0)}
      >
        {text}
      </Link>
    ) : (
      <span className="button large disabled" aria-disabled="true">
        {text}
      </span>
    )}
  </li>
);

/** Links to newer and older chats, when they don't all fit on one page. */
const Pager = ({ page, pageSize, total = 0, href }: PagerProps) => {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  if (lastPage === 1 && page === 1) return null;

  return (
    <nav aria-label="Síður">
      <ul className="actions pagination">
        <PagerLink
          text="Nýrri"
          // From a page after the last one, back to the last one.
          to={page > 1 ? href(Math.min(page - 1, lastPage)) : undefined}
        />
        <PagerLink
          text="Eldri"
          to={page < lastPage ? href(page + 1) : undefined}
        />
      </ul>
    </nav>
  );
};

export default Pager;
