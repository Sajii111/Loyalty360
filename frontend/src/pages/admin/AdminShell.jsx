import { Outlet } from 'react-router-dom';
import { Building2, LayoutDashboard, ShieldCheck, Users } from 'lucide-react';
import { PhoneBar, PhoneMenu, RailBrand, RailColumn, RailUser, Sheet, SkipLink, shellGrid, useFrame } from '../../components/AppShell';
import { Rail, RailGroup, RailLink, useRailPin } from '../../components/Rail';

const nav = [
  { to: '/admin', end: true, label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/businesses', label: 'Businesses', icon: Building2 },
  { to: '/admin/users', label: 'Users', icon: Users },
];

function AdminRail({ drawer = false, pinned, onTogglePin }) {
  return (
    <Rail drawer={drawer} pinned={pinned} onTogglePin={onTogglePin} label="Admin menu" footer={<RailUser />}>
      <RailBrand tile={<ShieldCheck className="size-[18px]" />} title="Platform admin" subtitle="Every business on Loyalty360" />
      <nav aria-label="Admin" className="-mx-3 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3">
        <RailGroup label="Console">
          {nav.map(({ to, end, label, icon }) => (
            <li key={to}>
              <RailLink to={to} end={end} icon={icon}>
                {label}
              </RailLink>
            </li>
          ))}
        </RailGroup>
      </nav>
    </Rail>
  );
}

// The platform admin's console: the same frame, rail and page sheet as the shop dashboard
export default function AdminShell() {
  useFrame();
  const [pinned, togglePin] = useRailPin();
  return (
    <div className={shellGrid(pinned)}>
      <SkipLink />
      <RailColumn>
        <AdminRail pinned={pinned} onTogglePin={togglePin} />
      </RailColumn>
      <PhoneBar
        menu={
          <PhoneMenu label="Admin menu">
            <AdminRail drawer />
          </PhoneMenu>
        }
      />
      <Sheet>
        <Outlet />
      </Sheet>
    </div>
  );
}
