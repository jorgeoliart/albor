import {
  BarChart3,
  FileCode2,
  Gauge,
  HardDrive,
  Headphones,
  PackageMinus,
  PieChart,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import type { ActiveView, ConnectionState, DeviceProfile } from '../types';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  connectionState: ConnectionState;
  deviceProfile: DeviceProfile | null;
  selectedCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: ActiveView;
  label: string;
  icon: typeof Smartphone;
}[] = [
  { id: 'transform', label: 'Albor · Root', icon: Headphones },
  { id: 'usb', label: 'Conexión y guía USB', icon: Smartphone },
  { id: 'bloatware', label: 'Limpiar bloatware', icon: PackageMinus },
  { id: 'performance', label: 'Rendimiento', icon: Gauge },
  { id: 'storage', label: 'WhatsApp y espacio', icon: HardDrive },
  { id: 'app_sizes', label: 'Peso por app', icon: PieChart },
  { id: 'compare', label: 'Comparativa', icon: BarChart3 },
  { id: 'scripts', label: 'Scripts Windows', icon: FileCode2 },
  { id: 'console', label: 'Consola e historial', icon: Terminal },
];

export function Sidebar({
  activeView,
  onSelectView,
  connectionState,
  deviceProfile,
  selectedCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const isConnected = connectionState === 'connected' && deviceProfile !== null;

  const content = (
    <div className="flex h-full flex-col bg-[var(--nv-surface)] border-r border-[var(--nv-border)] transition-colors duration-150">
      <div className="flex h-14 items-center justify-between px-5 border-b border-[var(--nv-border)]">
        <span className="nv-title text-[28px] leading-none text-[var(--nv-line)] whitespace-nowrap shrink-0">
          Albor
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar navegación"
          className="lg:hidden rounded p-1.5 text-[var(--nv-ink-secondary)] hover:bg-[var(--nv-elevated)] hover:text-[var(--nv-ink)] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Secciones principales">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)] border border-[var(--nv-copper)]/60'
                  : 'text-[var(--nv-ink-secondary)] border border-transparent hover:bg-[var(--nv-elevated)]/60 hover:text-[var(--nv-ink)]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[var(--nv-copper)]' : 'text-[var(--nv-line-soft)]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'bloatware' && selectedCount > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-[var(--nv-copper-text)]">
                  {selectedCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-4 border-t border-[var(--nv-border)]">
        <div className="text-[12px] text-[var(--nv-ink-secondary)]">Estado de sesión</div>
        {isConnected ? (
          <div className="mt-1.5 space-y-1">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--nv-ink)]">
              <span
                className="h-2 w-2 rounded-full bg-[var(--nv-ok)] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">{deviceProfile.model}</span>
            </div>
            <div className="font-mono text-[11.5px] tabular-nums text-[var(--nv-ink-secondary)]">
              Android {deviceProfile.androidVersion}
              {deviceProfile.oneUiVersion ? ` · One UI ${deviceProfile.oneUiVersion}` : ''}
            </div>
          </div>
        ) : (
          <div className="mt-1.5 space-y-1">
            <div className="text-[13px] font-medium text-[var(--nv-ink)]">
              {connectionState === 'awaiting_auth'
                ? 'Esperando autorización'
                : connectionState === 'connecting'
                  ? 'Conectando por USB'
                  : 'Sin dispositivo conectado'}
            </div>
            <div className="text-[12px] text-[var(--nv-ink-secondary)]">
              Referencia SM-A105M lista
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[252px] shrink-0 h-screen sticky top-0">
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--nv-overlay)' }}
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full">
            {content}
          </div>
        </div>
      )}
    </>
  );
}
