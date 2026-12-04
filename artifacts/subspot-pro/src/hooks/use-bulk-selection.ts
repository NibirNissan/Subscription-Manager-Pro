import { useState, useCallback } from "react";

export function useBulkSelection(ids: string[]) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const toggle = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAll = useCallback(() => {
    setSelectedIds(prev =>
      prev.size === ids.length && ids.length > 0 ? new Set() : new Set(ids)
    );
  }, [ids]);

  const clear = useCallback(() => setSelectedIds(new Set()), []);
  const selectOnly = useCallback((list: string[]) => setSelectedIds(new Set(list)), []);

  const isSelected = (id: string) => selectedIds.has(id);
  const allSelected = ids.length > 0 && selectedIds.size === ids.length;
  const someSelected = selectedIds.size > 0 && selectedIds.size < ids.length;
  const count = selectedIds.size;
  const hasSelection = count > 0;

  return { selectedIds, toggle, toggleAll, clear, selectOnly, isSelected, allSelected, someSelected, count, hasSelection };
}
