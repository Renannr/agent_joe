import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SessionSummary } from "@/hooks/useSessions";

function formatWhen(epochSeconds: number): string {
  const date = new Date(epochSeconds * 1000);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

interface SessionsSidebarProps {
  sessions: SessionSummary[];
  activeId: string | null;
  loading: boolean;
  error?: string | null;
  onSelect: (session: SessionSummary) => void;
  onNewChat: () => void;
  onDelete: (session: SessionSummary) => void;
}

export default function SessionsSidebar({
  sessions,
  activeId,
  loading,
  error,
  onSelect,
  onNewChat,
  onDelete,
}: SessionsSidebarProps) {
  // Two-step delete: first click on the trash asks for confirmation inside
  // the item itself; second click on "excluir" deletes.
  const [confirmId, setConfirmId] = useState<string | null>(null);

  return (
    <aside className="w-64 shrink-0 h-full border-r border-border flex flex-col bg-background">
      {/* Header — mesma altura do header do chat (h-14) */}
      <div className="h-14 px-3 flex items-center border-b border-border">
        <Button
          onClick={onNewChat}
          variant="outline"
          className="w-full justify-start gap-2 rounded-xl"
        >
          <Plus size={16} />
          Novo chat
        </Button>
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
        {error && (
          <p className="px-3 py-2 text-xs text-destructive">{error}</p>
        )}

        {loading && sessions.length === 0 && (
          <p className="px-3 py-2 text-xs text-muted-foreground select-none">
            carregando sessões...
          </p>
        )}

        {!loading && sessions.length === 0 && !error && (
          <p className="px-3 py-2 text-xs text-muted-foreground select-none">
            nenhuma sessão ainda
          </p>
        )}

        {sessions.map((session) =>
          confirmId === session.session_id ? (
            <div
              key={session.session_id}
              className="px-3 py-2 rounded-lg bg-muted flex items-center justify-between gap-2"
            >
              <span className="text-xs text-muted-foreground truncate">
                excluir "{session.name}"?
              </span>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => onDelete(session)}
                  className="text-xs text-destructive hover:underline"
                >
                  excluir
                </button>
                <button
                  onClick={() => setConfirmId(null)}
                  className="text-xs text-muted-foreground hover:underline"
                >
                  cancelar
                </button>
              </div>
            </div>
          ) : (
            <div
              key={session.session_id}
              className={cn(
                "group rounded-lg transition-colors",
                session.session_id === activeId && "bg-muted",
              )}
            >
              <div className="flex items-baseline justify-between gap-2 px-3 py-2">
                <button
                  onClick={() => onSelect(session)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block text-sm truncate">{session.name}</span>
                  {session.preview && session.preview !== session.name && (
                    <span className="block text-xs text-muted-foreground truncate">
                      {session.preview}
                    </span>
                  )}
                </button>
                <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums group-hover:hidden">
                  {formatWhen(session.last_activity)}
                </span>
                <button
                  onClick={() => setConfirmId(session.session_id)}
                  aria-label={`Excluir sessão ${session.name}`}
                  className="hidden shrink-0 text-muted-foreground hover:text-destructive group-hover:block"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ),
        )}
      </div>
    </aside>
  );
}