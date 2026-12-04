import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

export interface BulkAction {
  label: string;
  icon?: ReactNode;
  className?: string;
  onClick: () => void;
  confirm?: {
    title: string;
    description: string;
    confirmLabel?: string;
    confirmClassName?: string;
  };
}

interface BulkActionBarProps {
  count: number;
  onClear: () => void;
  actions: BulkAction[];
}

export function BulkActionBar({ count, onClear, actions }: BulkActionBarProps) {
  if (count === 0) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl max-w-[calc(100vw-1rem)] overflow-x-auto bg-slate-900 border border-indigo-500/40 shadow-2xl shadow-black/40 animate-in slide-in-from-bottom-4 duration-200 whitespace-nowrap">
      <span className="text-sm font-semibold text-indigo-400 mr-1">
        {count} selected
      </span>
      <div className="w-px h-5 bg-slate-700 shrink-0" />
      {actions.map((action, i) =>
        action.confirm ? (
          <AlertDialog key={i}>
            <AlertDialogTrigger asChild>
              <Button
                size="sm"
                variant="ghost"
                className={action.className ?? "text-slate-300 hover:text-white hover:bg-slate-800"}
              >
                {action.icon && <span className="mr-1.5 flex items-center">{action.icon}</span>}
                {action.label}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="bg-slate-900 border-slate-700">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-white">{action.confirm.title}</AlertDialogTitle>
                <AlertDialogDescription className="text-slate-400">
                  {action.confirm.description}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-slate-700 text-slate-300 hover:text-white bg-transparent">
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={action.onClick}
                  className={action.confirm.confirmClassName ?? "bg-red-600 hover:bg-red-700 text-white"}
                >
                  {action.confirm.confirmLabel ?? "Confirm"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          <Button
            key={i}
            size="sm"
            variant="ghost"
            className={action.className ?? "text-slate-300 hover:text-white hover:bg-slate-800"}
            onClick={action.onClick}
          >
            {action.icon && <span className="mr-1.5 flex items-center">{action.icon}</span>}
            {action.label}
          </Button>
        )
      )}
      <div className="w-px h-5 bg-slate-700 shrink-0" />
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7 text-slate-500 hover:text-slate-300 shrink-0"
        onClick={onClear}
        title="Clear selection"
      >
        <X size={14} />
      </Button>
    </div>
  );
}
