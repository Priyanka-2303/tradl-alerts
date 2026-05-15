import { useEffect } from 'react';
import ChartPane from './components/chart/ChartPane';
import ChatPane from './components/chat/ChatPane';
import AlertList from './components/AlertList';
import { tickEngine } from './services/tickEngine';

export default function App() {
  useEffect(() => {
    tickEngine.start();
    return () => tickEngine.stop();
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-bg text-ink">
      <header className="h-12 border-b border-border flex items-center px-4 gap-3 bg-panel shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-gradient-to-br from-accent to-good" />
          <span className="font-semibold tracking-tight">Tradl</span>
          <span className="text-ink3 text-xs">/ alerts</span>
        </div>
        <div className="flex-1" />
        <span className="text-ink3 text-[11px]">NSE · mock data · prototype</span>
      </header>

      <div className="flex-1 grid grid-cols-[400px_1fr] min-h-0">
        <div className="flex flex-col min-h-0">
          <div className="flex-1 min-h-0">
            <ChatPane />
          </div>
          <AlertList />
        </div>
        <ChartPane />
      </div>
    </div>
  );
}
