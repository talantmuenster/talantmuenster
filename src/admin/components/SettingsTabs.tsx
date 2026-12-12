'use client';

import { useEffect, useState } from 'react';
import { Building2, KeyRound } from 'lucide-react';
import OrgSettingsPage from '@/admin/pages/org-settings';
import AiSettingsPanel from '@/admin/components/AiSettingsPanel';

type Tab = 'org' | 'api';

const TABS: { id: Tab; label: string; icon: typeof Building2 }[] = [
  { id: 'org', label: 'Реквизиты организации', icon: Building2 },
  { id: 'api', label: 'API-ключи', icon: KeyRound },
];

export default function SettingsTabs() {
  const [tab, setTab] = useState<Tab>('org');

  // /admin/settings?tab=api opens the API tab directly
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'api') setTab('api');
  }, []);

  const select = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === 'api') url.searchParams.set('tab', 'api');
    else url.searchParams.delete('tab');
    window.history.replaceState(null, '', url.toString());
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8 inline-flex rounded-full bg-[#16235D]/[0.05] p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => select(id)}
            className={`flex items-center gap-2 rounded-full px-5 py-2 text-[14px] font-medium leading-5 transition ${
              tab === id ? 'bg-white text-[#0A102C] shadow-sm' : 'text-[#16235D]/55 hover:text-[#16235D]'
            }`}
          >
            <Icon className={`h-4 w-4 ${tab === id ? 'text-[#A8823A]' : ''}`} strokeWidth={1.7} />
            {label}
          </button>
        ))}
      </div>
      {tab === 'org' ? <OrgSettingsPage /> : <AiSettingsPanel />}
    </div>
  );
}
