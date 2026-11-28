import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Film,
  Home,
  Images,
  PanelLeftClose,
  PanelLeftOpen,
  PlusSquare,
  QrCode,
  RefreshCw,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { CreateEventView } from './components/CreateEventView';
import { DevelopingView } from './components/DevelopingView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EventDetailView } from './components/EventDetailView';
import { GuestJoinScreen } from './components/GuestJoinScreen';
import { HomeDashboard } from './components/HomeDashboard';
import { HostOverrideModal } from './components/HostOverrideModal';
import { MemoryGalleryView } from './components/MemoryGalleryView';
import { ProfileView } from './components/ProfileView';
import { QrPosterModal } from './components/QrPosterModal';
import { CameraViewfinder } from './components/CameraViewfinder';
import {
  deleteEventAsHost,
  fetchEventsByCodes,
  fetchUnlockedPhotosForEvents,
  getEventByCode,
  subscribeEvent,
  subscribeEventPhotos,
  subscribeGuest,
  subscribeHostedEvents,
  subscribeUserProfile,
} from './lib/eventService';
import { auth, db, ensureAnonymousAuth, testConnection } from './lib/firebase';
import {
  extractEventCode,
  getRecentEvents,
  getStoredGuestName,
  getStoredTheme,
  removeRecentEvent,
  saveRecentEvent,
  setStoredTheme,
  type ThemeMode,
} from './lib/storageLocal';
import {
  VALIDATION_LIMITS,
  type FlickEvent,
  type FlickGuest,
  type FlickPhoto,
  type RecentEventEntry,
  type UserProfile,
} from './types';

type AppPage = 'home' | 'create' | 'gallery' | 'profile' | 'event';
type EventSubView = 'detail' | 'camera' | 'roll';

function getInitialUrlEventCode(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const queryCandidate = params.get('event') || params.get('join') || params.get('code');
  if (queryCandidate) {
    const clean = queryCandidate.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (VALIDATION_LIMITS.EVENT_ID_PATTERN.test(clean)) return clean;
  }
  const fullExtracted = extractEventCode(window.location.href);
  if (VALIDATION_LIMITS.EVENT_ID_PATTERN.test(fullExtracted)) return fullExtracted;
  return null;
}

function AppContent() {
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authSetupError, setAuthSetupError] = useState<string | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [page, setPage] = useState<AppPage>('home');
  const [eventSubView, setEventSubView] = useState<EventSubView>('detail');

  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() =>
    getInitialUrlEventCode(),
  );
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [activeEvent, setActiveEvent] = useState<FlickEvent | null>(null);
  const [activeGuest, setActiveGuest] = useState<FlickGuest | null>(null);
  const [guestLookupDone, setGuestLookupDone] = useState(false);
  const prewarmedStreamRef = useRef<MediaStream | null>(null);

  const [eventPhotos, setEventPhotos] = useState<FlickPhoto[]>([]);
  const [eventPhotosLoading, setEventPhotosLoading] = useState(false);

  // User profile + real dashboard collections
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [hostedEvents, setHostedEvents] = useState<FlickEvent[]>([]);
  const [recentEntries, setRecentEntries] = useState<RecentEventEntry[]>(() => getRecentEvents());
  const [recentEventsDocs, setRecentEventsDocs] = useState<FlickEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [globalPhotos, setGlobalPhotos] = useState<FlickPhoto[]>([]);
  const [loadingGlobalPhotos, setLoadingGlobalPhotos] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showQrModal, setShowQrModal] = useState(false);
  const [showHostOverride, setShowHostOverride] = useState(false);
  const [showDeleteEventModal, setShowDeleteEventModal] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState(false);
  const [deleteEventError, setDeleteEventError] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? '' : prev));
    }, 2600);
  }, []);

  // Sync .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    setStoredTheme(theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const refreshRecent = useCallback(() => {
    setRecentEntries(getRecentEvents());
  }, []);

  const initAuth = useCallback(async () => {
    setAuthSetupError(null);
    try {
      await ensureAnonymousAuth();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        setAuthSetupError(
          'Anonymous Authentication is not enabled in your Firebase project yet. Enable Anonymous Sign-In inside Firebase Console and click Retry.',
        );
      } else {
        setAuthSetupError(
          err instanceof Error ? err.message : 'Unable to connect to Firebase Authentication.',
        );
      }
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        setAuthUser(user);
        setAuthSetupError(null);
        setAuthReady(true);
      } else {
        void initAuth();
      }
    });
    return () => unsub();
  }, [initAuth]);

  // Subscribe to current user profile & hosted events
  useEffect(() => {
    if (!authUser) return;
    setLoadingEvents(true);
    const unsubProfile = subscribeUserProfile(authUser.uid, (prof) => {
      setUserProfile(prof);
    });
    const unsubHosted = subscribeHostedEvents(
      authUser.uid,
      (list) => {
        setHostedEvents(list);
        setLoadingEvents(false);
      },
      () => setLoadingEvents(false),
    );
    return () => {
      unsubProfile();
      unsubHosted();
    };
  }, [authUser]);

  // Fetch live docs for recent joined/visited events
  useEffect(() => {
    if (!authUser) return;
    let cancelled = false;
    const codes = recentEntries.map((r) => r.id);
    if (codes.length === 0) {
      setRecentEventsDocs([]);
      return;
    }
    void fetchEventsByCodes(codes).then((docs) => {
      if (!cancelled) {
        setRecentEventsDocs(docs);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authUser, recentEntries]);

  const allUserEvents = useMemo(() => {
    const map = new Map<string, FlickEvent>();
    hostedEvents.forEach((ev) => map.set(ev.id, ev));
    recentEventsDocs.forEach((ev) => {
      if (!map.has(ev.id)) map.set(ev.id, ev);
    });
    if (activeEvent) map.set(activeEvent.id, activeEvent);
    return Array.from(map.values()).sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  }, [hostedEvents, recentEventsDocs, activeEvent]);

  const eventsById = useMemo(() => {
    const rec: Record<string, FlickEvent> = {};
    allUserEvents.forEach((ev) => {
      rec[ev.id] = ev;
    });
    return rec;
  }, [allUserEvents]);

  // Load unlocked photos across user's events for Home, Gallery, and Profile
  useEffect(() => {
    if (!authUser || allUserEvents.length === 0) {
      setGlobalPhotos([]);
      setLoadingGlobalPhotos(false);
      return;
    }
    let cancelled = false;
    setLoadingGlobalPhotos(true);
    void fetchUnlockedPhotosForEvents(allUserEvents)
      .then((items) => {
        if (!cancelled) {
          setGlobalPhotos(items);
          setLoadingGlobalPhotos(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingGlobalPhotos(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authUser, allUserEvents, eventPhotos.length]);

  // Resolve QR / invite link event code as soon as auth is ready
  useEffect(() => {
    if (!authReady || !authUser || !pendingInviteCode) return;

    let cancelled = false;
    void (async () => {
      try {
        const found = await getEventByCode(pendingInviteCode);
        if (cancelled) return;
        if (!found) {
          setInviteError(`Event "${pendingInviteCode}" was not found.`);
          setPendingInviteCode(null);
          return;
        }
        setActiveEventId(found.id);
        setActiveEvent(found);
        setPage('event');
        setEventSubView('camera');
        saveRecentEvent({
          id: found.id,
          name: found.name,
          eventDate: found.eventDate,
          role: found.hostUid === authUser.uid ? 'host' : 'guest',
          lastVisitedAt: Date.now(),
        });
        refreshRecent();
        setPendingInviteCode(null);
      } catch {
        if (!cancelled) {
          setInviteError('Could not load the invited event.');
          setPendingInviteCode(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, authUser, pendingInviteCode, refreshRecent]);

  // Subscribe to active event doc
  useEffect(() => {
    if (!authUser || !activeEventId) return;
    const unsub = subscribeEvent(activeEventId, (ev) => {
      setActiveEvent(ev);
    });
    return () => unsub();
  }, [authUser, activeEventId]);

  // Subscribe to guest membership in active event
  useEffect(() => {
    if (!authUser || !activeEventId) {
      setActiveGuest(null);
      setGuestLookupDone(false);
      return;
    }

    let cancelled = false;
    setGuestLookupDone(false);

    void getDoc(doc(db, 'events', activeEventId, 'guests', authUser.uid))
      .then((snap) => {
        if (cancelled) return;
        setActiveGuest(snap.exists() ? (snap.data() as FlickGuest) : null);
        setGuestLookupDone(true);
      })
      .catch(() => {
        if (!cancelled) setGuestLookupDone(true);
      });

    const unsub = subscribeGuest(activeEventId, authUser.uid, (guest) => {
      setActiveGuest(guest);
      setGuestLookupDone(true);
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [authUser, activeEventId]);

  const isRevealed = Boolean(
    activeEvent &&
      (activeEvent.isUnlocked ||
        (typeof activeEvent.revealAt === 'number' && nowMs >= activeEvent.revealAt)),
  );

  // Auto-advance clock until reveal arrives
  useEffect(() => {
    if (!activeEvent || isRevealed || typeof activeEvent.revealAt !== 'number') return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeEvent, isRevealed]);

  // Subscribe to active event photos once revealed
  useEffect(() => {
    if (!authUser || !activeEvent || !isRevealed) {
      setEventPhotos([]);
      setEventPhotosLoading(false);
      return;
    }

    let unsub: (() => void) | null = null;
    let retryTimer: number | null = null;
    let cancelled = false;

    const attach = () => {
      if (cancelled) return;
      setEventPhotosLoading(true);
      unsub = subscribeEventPhotos(
        activeEvent,
        (items) => {
          if (cancelled) return;
          setEventPhotos(items);
          setEventPhotosLoading(false);
        },
        (err) => {
          const code = (err as { code?: string })?.code || '';
          if (code === 'permission-denied' && !cancelled) {
            retryTimer = window.setTimeout(() => {
              if (unsub) unsub();
              attach();
            }, 2000);
          } else {
            setEventPhotosLoading(false);
          }
        },
      );
    };

    attach();

    return () => {
      cancelled = true;
      if (unsub) unsub();
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [authUser, activeEvent, isRevealed]);

  const enterEvent = (
    ev: FlickEvent,
    role: 'host' | 'guest',
    initialSubView: EventSubView = 'detail',
    openQrInitially = false,
  ) => {
    setInviteError('');
    setPendingInviteCode(null);
    setActiveEventId(ev.id);
    setActiveEvent(ev);
    setPage('event');
    setEventSubView(initialSubView);
    saveRecentEvent({
      id: ev.id,
      name: ev.name,
      eventDate: ev.eventDate,
      role,
      lastVisitedAt: Date.now(),
    });
    refreshRecent();

    const url = new URL(window.location.href);
    url.searchParams.set('event', ev.id);
    window.history.replaceState({}, '', url.toString());

    if (openQrInitially) {
      setShowQrModal(true);
    }
  };

  const leaveEvent = (targetPage: AppPage = 'home') => {
    setInviteError('');
    setPendingInviteCode(null);
    setActiveEventId(null);
    setActiveEvent(null);
    setActiveGuest(null);
    setGuestLookupDone(false);
    if (prewarmedStreamRef.current) {
      prewarmedStreamRef.current.getTracks().forEach((track) => track.stop());
      prewarmedStreamRef.current = null;
    }
    setEventPhotos([]);
    setShowQrModal(false);
    setShowHostOverride(false);
    setShowDeleteEventModal(false);
    setDeleteEventError('');
    setPage(targetPage);

    const url = new URL(window.location.href);
    url.searchParams.delete('event');
    url.searchParams.delete('join');
    url.searchParams.delete('code');
    if (url.hash) url.hash = '';
    if (url.pathname.toLowerCase().startsWith('/join/')) url.pathname = '/';
    window.history.replaceState({}, '', url.toString());
  };

  const handleConfirmDeleteEvent = async () => {
    if (!activeEvent || !authUser || deletingEvent) return;
    setDeleteEventError('');
    setDeletingEvent(true);
    try {
      await deleteEventAsHost(activeEvent.id, authUser.uid);
      removeRecentEvent(activeEvent.id);
      refreshRecent();
      leaveEvent('home');
      showToast('Event roll deleted.');
    } catch (err) {
      setDeleteEventError(err instanceof Error ? err.message : 'Unable to delete event.');
    } finally {
      setDeletingEvent(false);
    }
  };

  const handleCameraNavClick = () => {
    if (activeEvent) {
      setPage('event');
      setEventSubView('camera');
      return;
    }
    if (allUserEvents.length > 0) {
      const target = allUserEvents[0];
      enterEvent(target, target.hostUid === authUser?.uid ? 'host' : 'guest', 'camera');
      return;
    }
    setPage('create');
    showToast('Create or join an event camera roll to start shooting.');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0D0D0D] text-[#171717] dark:text-[#F5F5F5] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl overflow-hidden border border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-center mx-auto shadow-xs bg-[#F7F4EF]">
            <img
              src="/assets/aistudio/Minimalist_Flick_Camera_Icon_e36ffeb7.png"
              alt="Flick icon"
              className="w-full h-full object-cover scale-[1.32]"
            />
          </div>
          <p className="font-serif italic text-sm text-[#777777] dark:text-[#9E9E9E]">
            Loading Flick darkroom...
          </p>
        </div>
      </div>
    );
  }

  if (authSetupError || !authUser) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0D0D0D] text-[#171717] dark:text-[#F5F5F5] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-6 space-y-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-6 h-6 shrink-0" />
            <h1 className="font-serif text-xl font-semibold">Firebase Setup Required</h1>
          </div>
          <p className="text-sm text-[#777777] dark:text-[#9E9E9E] leading-relaxed">
            {authSetupError || 'Unable to initialize guest authentication.'}
          </p>
          <button
            type="button"
            onClick={() => void initAuth()}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry Connection</span>
          </button>
        </div>
      </div>
    );
  }

  const isHost = Boolean(activeEvent && activeEvent.hostUid === authUser.uid);
  const currentUserName =
    userProfile?.displayName || activeGuest?.displayName || getStoredGuestName() || 'Guest';
  const isFullScreenMobileCamera = page === 'event' && eventSubView === 'camera' && Boolean(activeGuest);

  const navItems = [
    {
      id: 'home' as const,
      label: 'Home',
      icon: Home,
      active: page === 'home',
      onClick: () => {
        if (activeEvent) leaveEvent('home');
        else setPage('home');
      },
    },
    {
      id: 'create' as const,
      label: 'Create',
      icon: PlusSquare,
      active: page === 'create',
      onClick: () => {
        if (activeEvent) leaveEvent('create');
        else setPage('create');
      },
    },
    {
      id: 'camera' as const,
      label: 'Camera',
      icon: Camera,
      active: page === 'event' && eventSubView === 'camera',
      onClick: handleCameraNavClick,
    },
    {
      id: 'gallery' as const,
      label: 'Gallery',
      icon: Images,
      active: page === 'gallery' || (page === 'event' && eventSubView === 'roll' && isRevealed),
      onClick: () => {
        if (activeEvent && isRevealed) {
          setPage('event');
          setEventSubView('roll');
        } else {
          setPage('gallery');
        }
      },
    },
    {
      id: 'profile' as const,
      label: 'Profile',
      icon: UserIcon,
      active: page === 'profile',
      onClick: () => setPage('profile'),
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0D0D0D] text-[#171717] dark:text-[#F5F5F5] flex relative transition-colors duration-150">
      {/* Subtle Analog Film Grain Texture */}
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed inset-0 z-[1] film-grain-overlay opacity-[0.03] dark:opacity-[0.05]"
      />

      {/* Desktop & Tablet Collapsible Editorial Sidebar */}
      <aside
        className={`no-print hidden md:flex flex-col shrink-0 sticky top-0 h-screen bg-[#FAFAFA] dark:bg-[#141414] border-r border-[#E5E5E5] dark:border-[#2B2B2B] z-20 transition-all duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#E5E5E5] dark:border-[#2B2B2B]">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => leaveEvent('home')}
              className="inline-flex items-center gap-2.5 cursor-pointer whitespace-nowrap group"
            >
              <span className="w-8 h-8 rounded-lg overflow-hidden border border-[#E5E5E5] dark:border-[#2B2B2B] shrink-0 bg-[#F7F4EF] shadow-2xs">
                <img
                  src="/assets/aistudio/Minimalist_Flick_Camera_Icon_e36ffeb7.png"
                  alt=""
                  className="w-full h-full object-cover scale-[1.32]"
                />
              </span>
              <span className="font-serif text-2xl font-semibold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                Flick
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((p) => !p)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#777777] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#EFEFEF] dark:hover:bg-[#1F1F1F] transition-colors cursor-pointer mx-auto"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  item.active
                    ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717]'
                    : 'text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F0F0F0] dark:hover:bg-[#1F1F1F]'
                } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            );
          })}

          {/* Contextual Active Event Navigation */}
          {activeEvent && (
            <div className="pt-5 mt-5 border-t border-[#E5E5E5] dark:border-[#2B2B2B] space-y-1.5">
              {!sidebarCollapsed && (
                <p className="px-3 text-[10px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E] truncate">
                  Active Roll · {activeEvent.id}
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  setPage('event');
                  setEventSubView('detail');
                }}
                className={`w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-xs font-medium transition-colors cursor-pointer ${
                  page === 'event' && eventSubView === 'detail'
                    ? 'bg-[#EAEAEA] dark:bg-[#242424] text-[#171717] dark:text-[#F5F5F5]'
                    : 'text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717]'
                } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
              >
                <Film className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{activeEvent.name}</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  setPage('event');
                  setEventSubView('roll');
                }}
                className={`w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-xs font-medium transition-colors cursor-pointer ${
                  page === 'event' && eventSubView === 'roll'
                    ? 'bg-[#EAEAEA] dark:bg-[#242424] text-[#171717] dark:text-[#F5F5F5]'
                    : 'text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717]'
                } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
              >
                <Images className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && (
                  <span>{isRevealed ? 'Event Gallery' : 'Developing Room'}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className={`w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-xs font-medium text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer ${
                  sidebarCollapsed ? 'justify-center px-0' : ''
                }`}
              >
                <QrCode className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span>Invite &amp; QR Poster</span>}
              </button>
            </div>
          )}
        </nav>

        {!sidebarCollapsed && (
          <div className="p-4 border-t border-[#E5E5E5] dark:border-[#2B2B2B]">
            <p className="font-serif italic text-xs text-[#777777] dark:text-[#9E9E9E]">
              “Every moment deserves a frame.”
            </p>
          </div>
        )}
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col relative z-[2]">
        {/* Mobile Compact Top App Bar (<= 56px, respects 15% aggregate sticky height cap) */}
        <header className="no-print md:hidden sticky top-0 z-30 h-14 px-4 bg-[#FFFFFF]/92 dark:bg-[#0D0D0D]/92 backdrop-blur-md border-b border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-between gap-3">
          {page !== 'home' || activeEvent || pendingInviteCode ? (
            <button
              type="button"
              onClick={() => leaveEvent('home')}
              aria-label="Return to home screen"
              className="min-h-[40px] px-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-xs font-medium inline-flex items-center gap-1.5 text-[#171717] dark:text-[#F5F5F5] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Home</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPage('home')}
              className="inline-flex items-center gap-2 cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg overflow-hidden border border-[#E5E5E5] dark:border-[#2B2B2B] shrink-0 bg-[#F7F4EF]">
                <img
                  src="/assets/aistudio/Minimalist_Flick_Camera_Icon_e36ffeb7.png"
                  alt=""
                  className="w-full h-full object-cover scale-[1.32]"
                />
              </span>
              <span className="font-serif text-xl font-semibold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                Flick
              </span>
            </button>
          )}

          <p className="font-serif text-base font-medium text-[#171717] dark:text-[#F5F5F5] truncate">
            {activeEvent ? activeEvent.name : page === 'create' ? 'New Camera' : page === 'gallery' ? 'Gallery' : page === 'profile' ? 'Profile' : ''}
          </p>

          <div className="shrink-0 flex items-center gap-1.5">
            {activeEvent ? (
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                aria-label="Invite via QR"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-center text-[#171717] dark:text-[#F5F5F5] cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPage('profile')}
                aria-label="Open profile"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-center text-[#171717] dark:text-[#F5F5F5] cursor-pointer"
              >
                <UserIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main
          className={`no-print flex-1 px-4 sm:px-8 lg:px-10 py-6 sm:py-10 ${
            isFullScreenMobileCamera ? 'pb-8 md:pb-10' : 'pb-24 md:pb-10'
          }`}
        >
          {inviteError && !activeEvent && (
            <div className="max-w-4xl mx-auto mb-6 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#B91C1C]/40 px-4 py-3 text-xs text-[#B91C1C] dark:text-red-400 flex items-center justify-between gap-3">
              <span>{inviteError}</span>
              <button
                type="button"
                onClick={() => setInviteError('')}
                className="underline font-medium cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {pendingInviteCode && !activeEvent ? (
            <div className="max-w-md mx-auto py-20 text-center space-y-2">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#777777]">
                {pendingInviteCode}
              </p>
              <p className="font-serif italic text-lg text-[#171717] dark:text-[#F5F5F5]">
                Opening invited camera roll...
              </p>
            </div>
          ) : page === 'home' ? (
            <HomeDashboard
              events={allUserEvents}
              recentEntries={recentEntries}
              recentPhotos={globalPhotos}
              loadingEvents={loadingEvents}
              onCreateNew={() => setPage('create')}
              onOpenEvent={(ev) =>
                enterEvent(ev, ev.hostUid === authUser.uid ? 'host' : 'guest', 'detail')
              }
              onJoinEvent={(ev) =>
                enterEvent(
                  ev,
                  ev.hostUid === authUser.uid ? 'host' : 'guest',
                  ev.hostUid === authUser.uid ? 'detail' : 'camera',
                )
              }
              onOpenGallery={() => setPage('gallery')}
              onRefreshRecent={refreshRecent}
            />
          ) : page === 'create' ? (
            <CreateEventView
              currentUid={authUser.uid}
              onBackHome={() => setPage('home')}
              onEventCreated={(created) => enterEvent(created, 'host', 'detail', true)}
            />
          ) : page === 'gallery' ? (
            <MemoryGalleryView
              mode="global"
              eventsById={eventsById}
              currentUid={authUser.uid}
              currentUserName={currentUserName}
              photos={globalPhotos}
              loading={loadingGlobalPhotos}
              onOpenEvent={(ev) =>
                enterEvent(ev, ev.hostUid === authUser.uid ? 'host' : 'guest', 'detail')
              }
            />
          ) : page === 'profile' ? (
            <ProfileView
              currentUid={authUser.uid}
              profile={userProfile}
              fallbackName={getStoredGuestName()}
              events={allUserEvents}
              photos={globalPhotos}
              theme={theme}
              onToggleTheme={toggleTheme}
              onOpenEvent={(ev) =>
                enterEvent(ev, ev.hostUid === authUser.uid ? 'host' : 'guest', 'detail')
              }
              onOpenGallery={() => setPage('gallery')}
            />
          ) : !activeEvent ? (
            <HomeDashboard
              events={allUserEvents}
              recentEntries={recentEntries}
              recentPhotos={globalPhotos}
              loadingEvents={loadingEvents}
              onCreateNew={() => setPage('create')}
              onOpenEvent={(ev) =>
                enterEvent(ev, ev.hostUid === authUser.uid ? 'host' : 'guest', 'detail')
              }
              onOpenGallery={() => setPage('gallery')}
              onRefreshRecent={refreshRecent}
            />
          ) : !guestLookupDone ? (
            <div className="max-w-md mx-auto py-20 text-center font-serif italic text-base text-[#777777]">
              Loading roll details...
            </div>
          ) : !activeGuest && eventSubView === 'camera' ? (
            <GuestJoinScreen
              event={activeEvent}
              currentUid={authUser.uid}
              defaultName={userProfile?.displayName}
              defaultAvatarUrl={userProfile?.avatarUrl}
              onJoined={(guest, prewarmedStream) => {
                if (prewarmedStreamRef.current && prewarmedStreamRef.current !== prewarmedStream) {
                  prewarmedStreamRef.current.getTracks().forEach((track) => track.stop());
                }
                prewarmedStreamRef.current = prewarmedStream ?? null;
                setActiveGuest(guest);
                setEventSubView('camera');
              }}
              onBackHome={() => leaveEvent('home')}
            />
          ) : eventSubView === 'camera' && activeGuest ? (
            <CameraViewfinder
              event={activeEvent}
              guest={activeGuest}
              consumeInitialStream={() => {
                const stream = prewarmedStreamRef.current;
                prewarmedStreamRef.current = null;
                return stream;
              }}
              onOpenRoll={() => setEventSubView('roll')}
              onBackToEvent={() => setEventSubView('detail')}
            />
          ) : eventSubView === 'roll' ? (
            isRevealed ? (
              <MemoryGalleryView
                mode="event"
                event={activeEvent}
                guest={
                  activeGuest || {
                    eventId: activeEvent.id,
                    guestUid: authUser.uid,
                    displayName: currentUserName,
                    shotsTaken: 0,
                  }
                }
                currentUid={authUser.uid}
                currentUserName={currentUserName}
                isHost={isHost}
                photos={eventPhotos}
                loading={eventPhotosLoading}
                onOpenCamera={() => setEventSubView('camera')}
                onBackToEvent={() => setEventSubView('detail')}
                onOpenQr={() => setShowQrModal(true)}
                onDeleteEvent={isHost ? () => setShowDeleteEventModal(true) : undefined}
              />
            ) : (
              <DevelopingView
                event={activeEvent}
                guest={
                  activeGuest || {
                    eventId: activeEvent.id,
                    guestUid: authUser.uid,
                    displayName: currentUserName,
                    shotsTaken: 0,
                  }
                }
                isHost={isHost}
                onRevealReached={() => setNowMs(Date.now())}
                onOpenCamera={() => setEventSubView('camera')}
                onBackToEvent={() => setEventSubView('detail')}
                onOpenQr={() => setShowQrModal(true)}
                onOpenHostOverride={() => setShowHostOverride(true)}
                onDeleteEvent={isHost ? () => setShowDeleteEventModal(true) : undefined}
              />
            )
          ) : (
            <EventDetailView
              event={activeEvent}
              guest={activeGuest}
              isHost={isHost}
              isRevealed={isRevealed}
              onBackHome={() => leaveEvent('home')}
              onOpenCamera={() => setEventSubView('camera')}
              onOpenRollOrGallery={() => setEventSubView('roll')}
              onOpenQr={() => setShowQrModal(true)}
              onOpenHostOverride={() => setShowHostOverride(true)}
              onDeleteEvent={() => setShowDeleteEventModal(true)}
            />
          )}
        </main>

        {/* Mobile Bottom Navigation Bar (hidden on full-screen Camera Viewfinder) */}
        {!isFullScreenMobileCamera && (
          <nav
            aria-label="Mobile bottom navigation"
            className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#FFFFFF]/95 dark:bg-[#0D0D0D]/95 backdrop-blur-md border-t border-[#E5E5E5] dark:border-[#2B2B2B] grid grid-cols-5 items-center px-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                    item.active
                      ? 'text-[#171717] dark:text-[#F5F5F5]'
                      : 'text-[#777777] dark:text-[#9E9E9E]'
                  }`}
                >
                  <Icon className="w-[20px] h-[20px]" strokeWidth={item.active ? 2.2 : 1.75} />
                  <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Subtle Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="no-print fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-medium shadow-xl"
        >
          {toastMessage}
        </div>
      )}

      {/* Modals */}
      {showQrModal && activeEvent && (
        <QrPosterModal event={activeEvent} onClose={() => setShowQrModal(false)} />
      )}

      {showHostOverride && activeEvent && (
        <HostOverrideModal
          eventId={activeEvent.id}
          eventName={activeEvent.name}
          currentUid={authUser.uid}
          onClose={() => setShowHostOverride(false)}
          onUnlocked={() => {
            setShowHostOverride(false);
            setEventSubView('roll');
            showToast('Gallery unlocked for everyone.');
          }}
        />
      )}

      {showDeleteEventModal && activeEvent && (
        <div
          className="fixed inset-0 z-50 bg-[#171717]/65 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-event-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E5E5] dark:border-[#2B2B2B]">
              <h2
                id="delete-event-title"
                className="font-serif text-xl font-semibold text-[#171717] dark:text-[#F5F5F5]"
              >
                Delete Event Roll
              </h2>
              <button
                type="button"
                onClick={() => setShowDeleteEventModal(false)}
                disabled={deletingEvent}
                aria-label="Close delete event modal"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#777777] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-[#777777] dark:text-[#9E9E9E] leading-relaxed">
                This will permanently delete{' '}
                <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  {activeEvent.name}
                </span>{' '}
                and all {activeEvent.totalPhotos} stored{' '}
                {activeEvent.totalPhotos === 1 ? 'frame' : 'frames'}. This action cannot be undone.
              </p>

              {deleteEventError && (
                <p role="alert" className="text-xs text-[#B91C1C] font-medium">
                  {deleteEventError}
                </p>
              )}

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeleteEventModal(false)}
                  disabled={deletingEvent}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F5F5F5] dark:bg-[#222222] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDeleteEvent()}
                  disabled={deletingEvent}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-red-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{deletingEvent ? 'Deleting...' : 'Delete Forever'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
