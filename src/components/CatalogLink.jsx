import { Link } from "react-router-dom";

// Opens the catalog page, which is generated from the product list and can be
// saved as PDF from there.
export default function CatalogLink({ className = "", children, onClick }) {
  return (
    <Link to="/katalog" onClick={onClick} className={className}>
      {children}
    </Link>
  );
}
