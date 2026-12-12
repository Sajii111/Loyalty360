import { useLocation } from 'react-router-dom';
import { cx } from './ui';

// Each new page settles in from a few pixels below (CSS, so it stays smooth while the page loads its data).
// Changing only the query string, such as a period filter, does not replay it.
export default function PageTransition({ children, className }) {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className={cx('page-enter', className)}>
      {children}
    </div>
  );
}
