import { useState } from 'react';
import { SegTabs } from '../components.jsx';
import Team from './Team.jsx';
import LiveMap from './Map.jsx';

const TABS = [
  { id: 'teams', label: 'Teams' },
  { id: 'maps', label: 'Maps' }
];

export default function TeamsWorkspace(props) {
  const [tab, setTab] = useState('teams');
  const toggle = <SegTabs tabs={TABS} active={tab} onChange={setTab} ariaLabel="Teams workspace view" />;
  return tab === 'maps'
    ? <LiveMap {...props} headerActions={toggle} />
    : <Team {...props} headerActions={toggle} />;
}
