"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppHeader } from "./app-header";

export type HeaderActionsConfig = {
  showFavoritesOnly?: boolean;
  onSelectFavorites?: () => void;
  onSelectActiveRental?: () => void;
};

type HeaderShellContextValue = {
  setShowFavoritesOnly: (value: boolean) => void;
  setCallbacks: (callbacks: {
    onSelectFavorites?: () => void;
    onSelectActiveRental?: () => void;
  }) => void;
};

const HeaderShellContext = createContext<HeaderShellContextValue | null>(null);

export function AppShell({ children }: { children: ReactNode }) {
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [hasFavoritesHandler, setHasFavoritesHandler] = useState(false);
  const [hasActiveRentalHandler, setHasActiveRentalHandler] = useState(false);
  const callbacksRef = useRef<{
    onSelectFavorites?: () => void;
    onSelectActiveRental?: () => void;
  }>({});

  const setCallbacks = useCallback(
    (next: { onSelectFavorites?: () => void; onSelectActiveRental?: () => void }) => {
      callbacksRef.current = next;
      setHasFavoritesHandler(Boolean(next.onSelectFavorites));
      setHasActiveRentalHandler(Boolean(next.onSelectActiveRental));
    },
    []
  );

  const handleSelectFavorites = useCallback(() => {
    callbacksRef.current.onSelectFavorites?.();
  }, []);

  const handleSelectActiveRental = useCallback(() => {
    callbacksRef.current.onSelectActiveRental?.();
  }, []);

  return (
    <HeaderShellContext.Provider value={{ setShowFavoritesOnly, setCallbacks }}>
      <AppHeader
        showFavoritesOnly={showFavoritesOnly}
        onSelectFavorites={hasFavoritesHandler ? handleSelectFavorites : undefined}
        onSelectActiveRental={hasActiveRentalHandler ? handleSelectActiveRental : undefined}
      />
      {children}
    </HeaderShellContext.Provider>
  );
}

export function useAppHeaderConfig(config: HeaderActionsConfig) {
  const ctx = useContext(HeaderShellContext);
  const latestRef = useRef(config);

  useEffect(() => {
    latestRef.current = config;
  });

  useEffect(() => {
    if (!ctx) return;
    ctx.setShowFavoritesOnly(Boolean(config.showFavoritesOnly));
  }, [ctx, config.showFavoritesOnly]);

  useEffect(() => {
    if (!ctx) return;
    ctx.setCallbacks({
      onSelectFavorites: config.onSelectFavorites
        ? () => latestRef.current.onSelectFavorites?.()
        : undefined,
      onSelectActiveRental: config.onSelectActiveRental
        ? () => latestRef.current.onSelectActiveRental?.()
        : undefined,
    });
    return () => {
      ctx.setShowFavoritesOnly(false);
      ctx.setCallbacks({});
    };
    // Register handler availability once per page mount; latestRef keeps callbacks fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx]);
}
