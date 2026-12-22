import { useState } from 'react';
import TopBar from './TopBar';
import Sidebar from './Sidebar';
import Footer from './Footer';
import ReminderBanners from './ReminderBanners';
import ImpactModal from './ImpactModal';

export default function AppShell({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-cream">
      <TopBar onMenuToggle={() => setSidebarOpen(o => !o)} />

      {/* Reminder notification cards banner stack */}
      <ReminderBanners />

      {/* Personalized milestone celebration modal */}
      <ImpactModal />

      <div className="flex flex-1 relative">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
          <div className="flex-1 p-5 md:p-8 max-w-7xl w-full mx-auto">
            {children}
          </div>
          <Footer />
        </main>
      </div>
    </div>
  );
}
