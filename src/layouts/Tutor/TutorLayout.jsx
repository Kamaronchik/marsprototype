import { ScrollText } from 'lucide-react';
import AppShell from '../../shells/AppShell';

const menuItems = [
  { label: 'nav.marsRules', path: '/tutor', icon: ScrollText },
];

const TutorLayout = () => <AppShell menuItems={menuItems} eyebrow="eyebrow.tutor" />;

export default TutorLayout;
