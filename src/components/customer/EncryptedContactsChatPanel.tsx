import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronRight,
  Lock,
  MessageSquareLock,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  buildIsolatedChatId,
  DecryptedChatMessage,
  encryptedContactsChatService,
  IsolatedPrivateChatRoom,
  PeerPresenceState,
  PrivateMatchedContact,
} from '../../services/EncryptedContactsChatService';
import { DevicePermissionsService } from '../../services/DevicePermissionsService';

interface EncryptedContactsChatPanelProps {
  myUid: string;
  myPhone: string;
  myDisplayName: string;
}

function formatTimeShort(ms?: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString('ar-YE', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatLastSeen(ms?: number): string {
  if (!ms) return 'غير متصل حالياً';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'آخر ظهور منذ لحظات';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `آخر ظهور منذ ${diffMin} دقيقة`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `آخر ظهور منذ ${diffHr} ساعة`;
  return `آخر ظهور ${new Date(ms).toLocaleDateString('ar-YE')}`;
}

export const EncryptedContactsChatPanel: React.FC<EncryptedContactsChatPanelProps> = ({
  myUid,
  myPhone,
  myDisplayName,
}) => {
  const [identityReady, setIdentityReady] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [myIdentity, setMyIdentity] = useState<{
    publicKeyJwk: JsonWebKey;
    fingerprint: string;
    phoneHash: string;
  } | null>(null);

  const [contactsPermStatus, setContactsPermStatus] = useState<'granted' | 'denied' | 'prompt'>('prompt');
  const [contacts, setContacts] = useState<PrivateMatchedContact[]>([]);
  const [rooms, setRooms] = useState<IsolatedPrivateChatRoom[]>([]);
  const [presenceByUid, setPresenceByUid] = useState<Record<string, PeerPresenceState>>({});

  const [syncingContacts, setSyncingContacts] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [listMode, setListMode] = useState<'chats' | 'contacts'>('chats');

  // Add Contact By Phone Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [manualPhone, setManualPhone] = useState('');
  const [manualName, setManualName] = useState('');
  const [addingManual, setAddingManual] = useState(false);
  const [manualFeedback, setManualFeedback] = useState<string | null>(null);

  // Active Isolated Chat Room
  const [activePeer, setActivePeer] = useState<{
    chatId: string;
    peerUid: string;
    peerName: string;
    peerPublicKeyJwk: JsonWebKey;
    peerFingerprint: string;
  } | null>(null);
  const activeChatIdRef = useRef<string | null>(null);
  const [messages, setMessages] = useState<DecryptedChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeChatIdRef.current = activePeer?.chatId || null;
  }, [activePeer]);

  // 1. Initialize E2EE Identity + Presence + Subscriptions (single unified listener)
  useEffect(() => {
    let cancelled = false;
    let unsubContacts: (() => void) | null = null;
    let unsubRooms: (() => void) | null = null;

    const boot = async () => {
      try {
        setIdentityError(null);
        const perm = await DevicePermissionsService.checkRealPermissionStatus('contacts');
        if (!cancelled) setContactsPermStatus(perm);

        const idInfo = await encryptedContactsChatService.ensureIdentityAndDirectory({
          uid: myUid,
          phone: myPhone,
          displayName: myDisplayName,
        });
        if (cancelled) return;

        setMyIdentity({
          publicKeyJwk: idInfo.publicKeyJwk,
          fingerprint: idInfo.fingerprint,
          phoneHash: idInfo.phoneHash,
        });
        setIdentityReady(true);

        encryptedContactsChatService.startPresenceHeartbeat(myUid, myPhone);

        unsubContacts = encryptedContactsChatService.subscribeToMyPrivateContacts(myUid, (list) => {
          if (!cancelled) setContacts(list);
        });
        unsubRooms = encryptedContactsChatService.subscribeToMyPrivateChatsAndReceipts(
          myUid,
          activeChatIdRef,
          (roomList) => {
            if (!cancelled) setRooms(roomList);
          }
        );
      } catch (err: any) {
        if (!cancelled) {
          setIdentityError(err?.message || 'تعذر تهيئة منظومة التشفير الطرفي حالياً.');
        }
      }
    };

    boot();

    return () => {
      cancelled = true;
      unsubContacts?.();
      unsubRooms?.();
    };
  }, [myUid, myPhone, myDisplayName]);

  // 2. Subscribe to real-time Online Presence for all visible peers
  const trackedPeerUids = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => c.peerUid && set.add(c.peerUid));
    rooms.forEach((r) => {
      const peer = r.participants.find((u) => u !== myUid);
      if (peer) set.add(peer);
    });
    if (activePeer?.peerUid) set.add(activePeer.peerUid);
    return Array.from(set).sort();
  }, [contacts, rooms, activePeer, myUid]);

  useEffect(() => {
    if (trackedPeerUids.length === 0) return;
    const unsubs = trackedPeerUids.map((uid) =>
      encryptedContactsChatService.subscribeToPeerPresence(uid, (p) => {
        setPresenceByUid((prev) => ({ ...prev, [uid]: p }));
      })
    );
    return () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }, [trackedPeerUids.join(',')]);

  // 3. Subscribe to Active Isolated Chat Messages
  useEffect(() => {
    if (!activePeer || !identityReady) {
      setMessages([]);
      return;
    }
    const unsub = encryptedContactsChatService.subscribeToIsolatedChatMessages({
      chatId: activePeer.chatId,
      myUid,
      peerPublicKeyJwk: activePeer.peerPublicKeyJwk,
      onMessages: (list) => {
        setMessages(list);
        window.setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      },
    });
    return () => unsub();
  }, [activePeer?.chatId, identityReady, myUid]);

  const handleSyncContacts = async () => {
    setSyncingContacts(true);
    setStatusBanner(null);
    try {
      const res = await encryptedContactsChatService.syncContactsFromDevice({
        myUid,
        myPhone,
      });
      setStatusBanner(res.message);
      const updatedPerm = await DevicePermissionsService.checkRealPermissionStatus('contacts');
      setContactsPermStatus(updatedPerm);
      if (res.matchedCount > 0) {
        setListMode('contacts');
      }
    } catch (err: any) {
      setStatusBanner(err?.message || 'حدث خطأ أثناء فحص جهات الاتصال.');
    } finally {
      setSyncingContacts(false);
    }
  };

  const handleAddManualContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPhone.trim()) return;
    setAddingManual(true);
    setManualFeedback(null);
    try {
      const res = await encryptedContactsChatService.addContactByPhone({
        myUid,
        myPhone,
        targetPhone: manualPhone,
        localNickname: manualName,
      });
      setManualFeedback(res.message);
      if (res.ok && res.contact) {
        setManualPhone('');
        setManualName('');
        setTimeout(() => {
          setShowAddModal(false);
          setManualFeedback(null);
        }, 1200);
      }
    } catch (err: any) {
      setManualFeedback(err?.message || 'تعذر التحقق من الرقم.');
    } finally {
      setAddingManual(false);
    }
  };

  const openChatWithContact = async (contact: PrivateMatchedContact) => {
    if (!myIdentity) return;
    const chatId = await encryptedContactsChatService.openOrCreateIsolatedChat({
      myUid,
      myDisplayName,
      myPublicKeyJwk: myIdentity.publicKeyJwk,
      myFingerprint: myIdentity.fingerprint,
      peerUid: contact.peerUid,
      peerDisplayName: contact.localContactName || contact.registeredDisplayName,
      peerPublicKeyJwk: contact.peerPublicKeyJwk,
      peerFingerprint: contact.peerKeyFingerprint,
    });
    setActivePeer({
      chatId,
      peerUid: contact.peerUid,
      peerName: contact.localContactName || contact.registeredDisplayName,
      peerPublicKeyJwk: contact.peerPublicKeyJwk,
      peerFingerprint: contact.peerKeyFingerprint,
    });
  };

  const openExistingRoom = (room: IsolatedPrivateChatRoom) => {
    const peerUid = room.participants.find((u) => u !== myUid) || '';
    const matchedContact = contacts.find((c) => c.peerUid === peerUid);
    const peerPubKey =
      room.participantPublicKeys?.[peerUid] || matchedContact?.peerPublicKeyJwk;
    if (!peerUid || !peerPubKey) return;

    setActivePeer({
      chatId: room.chatId,
      peerUid,
      peerName:
        matchedContact?.localContactName ||
        room.participantNames?.[peerUid] ||
        'مستخدم Store pro',
      peerPublicKeyJwk: peerPubKey,
      peerFingerprint:
        room.participantFingerprints?.[peerUid] ||
        matchedContact?.peerKeyFingerprint ||
        '',
    });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeer || !draft.trim() || sending) return;
    const textToSend = draft.trim();
    setDraft('');
    setSending(true);
    try {
      await encryptedContactsChatService.sendEncryptedMessage({
        chatId: activePeer.chatId,
        myUid,
        myDisplayName,
        peerUid: activePeer.peerUid,
        peerPublicKeyJwk: activePeer.peerPublicKeyJwk,
        plaintext: textToSend,
      });
    } catch (err: any) {
      setDraft(textToSend);
      setStatusBanner(err?.message || 'تعذر إرسال الرسالة المشفرة.');
    } finally {
      setSending(false);
    }
  };

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.localContactName.toLowerCase().includes(q) ||
        c.registeredDisplayName.toLowerCase().includes(q) ||
        c.maskedPhone.includes(q)
    );
  }, [contacts, searchQuery]);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) => {
      const peerUid = r.participants.find((u) => u !== myUid) || '';
      const contactName = contacts.find((c) => c.peerUid === peerUid)?.localContactName || '';
      const roomName = r.participantNames?.[peerUid] || '';
      return contactName.toLowerCase().includes(q) || roomName.toLowerCase().includes(q);
    });
  }, [rooms, contacts, searchQuery, myUid]);

  // =====================================================================
  // ACTIVE ISOLATED CHAT ROOM SCREEN
  // =====================================================================
  if (activePeer) {
    const peerPresence = presenceByUid[activePeer.peerUid];
    const isPeerOnline = Boolean(peerPresence?.isOnline);

    return (
      <div
        dir="rtl"
        className="rounded-3xl bg-slate-950 border border-violet-500/30 shadow-2xl overflow-hidden flex flex-col h-[calc(100vh-170px)] min-h-[520px]"
      >
        {/* Chat Header */}
        <div className="bg-slate-900/95 border-b border-slate-800 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActivePeer(null)}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center shrink-0"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <div className="relative shrink-0">
              <div className="w-11 h-11 rounded-2xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-violet-200 font-black text-base">
                {activePeer.peerName.slice(0, 1)}
              </div>
              <span
                className={`w-3.5 h-3.5 rounded-full border-2 border-slate-900 absolute -bottom-0.5 -left-0.5 ${
                  isPeerOnline ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white truncate">{activePeer.peerName}</h3>
              <p className={`text-[11px] font-bold ${isPeerOnline ? 'text-emerald-400' : 'text-slate-400'}`}>
                {isPeerOnline ? 'متصل الآن' : formatLastSeen(peerPresence?.lastSeenMs)}
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-xl shrink-0">
            <Lock className="w-3.5 h-3.5" />
            <span>مشفرة طرف لطرف</span>
          </div>
        </div>

        {/* E2EE Isolation Security Banner */}
        <div className="bg-violet-950/35 border-b border-violet-500/20 px-4 py-2 text-[11px] text-violet-200 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            هذه المحادثة معزولة تماماً ومشفرة بمفتاح فريد (ECDH P-256 + AES-256-GCM) — لا يمكن لأي متجر أو طرف ثالث قراءتها.
          </span>
          {activePeer.peerFingerprint && (
            <span className="font-mono text-[10px] text-slate-400">
              بصمة المفتاح: {activePeer.peerFingerprint}
            </span>
          )}
        </div>

        {/* Decrypted Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#070b14]">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2 text-slate-400">
              <MessageSquareLock className="w-10 h-10 text-violet-400/70" />
              <p className="text-sm font-bold text-slate-200">بدء محادثة مشفرة ومعزولة</p>
              <p className="text-xs max-w-xs">
                كل رسالة تكتبها هنا تُشفّر على جهازك قبل إرسالها ولا تُفك إلا على جهاز الطرف الآخر.
              </p>
            </div>
          )}

          {messages.map((msg) => {
            const isMine = msg.senderUid === myUid;
            return (
              <div
                key={msg.id}
                className={`flex ${isMine ? 'justify-start' : 'justify-end'}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 shadow-md space-y-1 ${
                    isMine
                      ? 'bg-emerald-600 text-white rounded-tr-sm'
                      : 'bg-slate-800/95 text-slate-100 border border-slate-700/80 rounded-tl-sm'
                  }`}
                >
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                    {msg.text}
                  </p>
                  <div
                    className={`flex items-center justify-end gap-1.5 text-[10px] ${
                      isMine ? 'text-emerald-100/90' : 'text-slate-400'
                    }`}
                  >
                    <span>{formatTimeShort(msg.createdAtMs)}</span>
                    {isMine && (
                      <span
                        title={
                          msg.status === 'read'
                            ? 'تمت القراءة'
                            : msg.status === 'delivered'
                            ? 'وصلت الرسالة'
                            : 'تم الإرسال'
                        }
                        className="inline-flex items-center"
                      >
                        {msg.status === 'read' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                        ) : msg.status === 'delivered' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-white/75" />
                        ) : (
                          <Check className="w-3.5 h-3.5 text-white/70" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Encrypted Message Composer */}
        <form
          onSubmit={handleSendMessage}
          className="bg-slate-900 border-t border-slate-800 p-3 flex items-center gap-2"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="اكتب رسالة مشفرة..."
            className="flex-1 min-h-[46px] px-4 rounded-2xl bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            className="min-h-[46px] min-w-[46px] px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black flex items-center justify-center gap-1.5 transition active:scale-95"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline text-xs">إرسال</span>
          </button>
        </form>
      </div>
    );
  }

  // =====================================================================
  // MAIN CONTACTS & ISOLATED CHATS HUB
  // =====================================================================
  return (
    <div dir="rtl" className="space-y-4 pb-24">
      {/* Header & Contacts Sync Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#171230] via-[#0f172a] to-[#0b1b24] border border-violet-500/30 p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-violet-500/20 border border-violet-400/35 flex items-center justify-center text-violet-300 shrink-0">
              <MessageSquareLock className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">المراسلة المشفرة لجهات الاتصال</h2>
              <p className="text-xs text-slate-300 mt-0.5">
                راسل جهات اتصالك المسجلين في Store pro مع معرفة حالة الاتصال ووصول الرسالة وقراءتها — كل محادثة معزولة ومشفرة تماماً.
              </p>
            </div>
          </div>

          {myIdentity && (
            <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>التشفير الطرفي نشط • {myIdentity.fingerprint.slice(0, 9)}</span>
            </div>
          )}
        </div>

        {/* Actions Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!identityReady || syncingContacts}
            onClick={handleSyncContacts}
            className="min-h-[46px] px-4 rounded-2xl bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-white text-xs font-black flex items-center gap-2 transition active:scale-95"
          >
            <RefreshCw className={`w-4 h-4 ${syncingContacts ? 'animate-spin' : ''}`} />
            <span>
              {syncingContacts
                ? 'جاري فحص جهات الاتصال بأمان...'
                : contactsPermStatus === 'granted'
                ? 'مزامنة جهات الاتصال المسجلين'
                : 'منح صلاحية جهات الاتصال والفحص'}
            </span>
          </button>

          <button
            type="button"
            disabled={!identityReady}
            onClick={() => {
              setManualFeedback(null);
              setShowAddModal(true);
            }}
            className="min-h-[46px] px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold flex items-center gap-2 transition"
          >
            <UserPlus className="w-4 h-4 text-emerald-400" />
            <span>إضافة جهة اتصال بالرقم</span>
          </button>
        </div>

        {identityError && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-200 font-bold">
            {identityError}
          </div>
        )}

        {statusBanner && (
          <div className="rounded-2xl bg-slate-900/90 border border-emerald-500/35 p-3 text-xs text-emerald-200 font-bold">
            {statusBanner}
          </div>
        )}

        {/* Privacy Assurance */}
        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1">
            <Lock className="w-3.5 h-3.5 text-violet-400" />
            أرقام هاتفك لا تُرفع للعامة أبداً (تُفحص ببصمة SHA-256 محلياً)
          </span>
          <span>•</span>
          <span>عزل كامل لكل مستخدم وكل دردشة</span>
          <span>•</span>
          <span>إيصالات التسليم ✓✓ والقراءة ✓✓ الفورية</span>
        </div>
      </div>

      {/* Mode Switcher + Search */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="grid grid-cols-2 gap-2 sm:w-72">
          <button
            type="button"
            onClick={() => setListMode('chats')}
            className={`min-h-[44px] rounded-2xl text-xs font-black border transition ${
              listMode === 'chats'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-slate-900 text-slate-200 border-slate-800'
            }`}
          >
            المحادثات ({rooms.length})
          </button>
          <button
            type="button"
            onClick={() => setListMode('contacts')}
            className={`min-h-[44px] rounded-2xl text-xs font-black border transition ${
              listMode === 'contacts'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-slate-900 text-slate-200 border-slate-800'
            }`}
          >
            جهات الاتصال ({contacts.length})
          </button>
        </div>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بالاسم في المحادثات أو جهات الاتصال..."
            className="w-full min-h-[44px] pr-10 pl-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
          />
        </div>
      </div>

      {/* CHATS LIST */}
      {listMode === 'chats' && (
        <div className="space-y-2.5">
          {filteredRooms.map((room) => {
            const peerUid = room.participants.find((u) => u !== myUid) || '';
            const matched = contacts.find((c) => c.peerUid === peerUid);
            const peerName =
              matched?.localContactName || room.participantNames?.[peerUid] || 'مستخدم Store pro';
            const presence = presenceByUid[peerUid];
            const isOnline = Boolean(presence?.isOnline);
            const isLastMine = room.lastSenderUid === myUid;

            return (
              <button
                key={room.chatId}
                type="button"
                onClick={() => openExistingRoom(room)}
                className="w-full text-right rounded-2xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-violet-500/40 p-3.5 flex items-center justify-between gap-3 transition"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="relative shrink-0">
                    <div className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-200 font-black text-base">
                      {peerName.slice(0, 1)}
                    </div>
                    <span
                      className={`w-3.5 h-3.5 rounded-full border-2 border-slate-900 absolute -bottom-0.5 -left-0.5 ${
                        isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-white truncate">{peerName}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {formatTimeShort(room.lastMessageAtMs)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-400">
                      {isLastMine && (
                        <span className="shrink-0">
                          {room.lastMessageStatus === 'read' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                          ) : room.lastMessageStatus === 'delivered' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-slate-500" />
                          )}
                        </span>
                      )}
                      <span className="truncate">
                        {room.lastMessagePreviewDecrypted || 'محادثة مشفرة جاهزة'}
                      </span>
                    </div>
                  </div>
                </div>

                {room.unreadCount > 0 && (
                  <span className="min-w-[24px] h-6 px-2 rounded-full bg-emerald-500 text-slate-950 text-[11px] font-black flex items-center justify-center shrink-0">
                    {room.unreadCount}
                  </span>
                )}
              </button>
            );
          })}

          {filteredRooms.length === 0 && (
            <div className="rounded-2xl bg-slate-900/75 border border-slate-800 p-8 text-center space-y-2.5">
              <Users className="w-10 h-10 text-violet-400/70 mx-auto" />
              <p className="text-sm font-bold text-white">لا توجد محادثات مشفرة بعد</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                اضغط «مزامنة جهات الاتصال المسجلين» أو «إضافة جهة اتصال بالرقم» لبدء مراسلة آمنة ومعزولة مع معارفك المسجلين في Store pro.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ISOLATED MATCHED CONTACTS LIST */}
      {listMode === 'contacts' && (
        <div className="space-y-2.5">
          {filteredContacts.map((contact) => {
            const presence = presenceByUid[contact.peerUid];
            const isOnline = Boolean(presence?.isOnline);
            return (
              <div
                key={contact.phoneHash}
                className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300 font-black">
                      {contact.localContactName.slice(0, 1)}
                    </div>
                    <span
                      className={`w-3.5 h-3.5 rounded-full border-2 border-slate-900 absolute -bottom-0.5 -left-0.5 ${
                        isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-black text-white truncate">
                      {contact.localContactName}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                      <span className={isOnline ? 'text-emerald-400 font-bold' : ''}>
                        {isOnline ? 'متصل الآن' : formatLastSeen(presence?.lastSeenMs)}
                      </span>
                      <span>•</span>
                      <span className="font-mono">{contact.maskedPhone}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openChatWithContact(contact)}
                    className="min-h-[42px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
                  >
                    مراسلة
                  </button>
                  <button
                    type="button"
                    aria-label="إزالة جهة الاتصال"
                    onClick={() =>
                      encryptedContactsChatService.removePrivateContact(myUid, contact.phoneHash)
                    }
                    className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}

          {filteredContacts.length === 0 && (
            <div className="rounded-2xl bg-slate-900/75 border border-slate-800 p-8 text-center space-y-2">
              <Phone className="w-9 h-9 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-slate-200">قائمة جهات الاتصال المعزولة فارغة حالياً</p>
              <p className="text-xs text-slate-400">
                اضغط «مزامنة جهات الاتصال» أعلاه أو أضف رقم أي شخص لديه حساب Store pro.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Manual Add Contact Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white">إضافة جهة اتصال مسجلة في Store pro</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddManualContact} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">رقم الهاتف</label>
                <input
                  type="tel"
                  required
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                  placeholder="مثلاً: 777123456"
                  dir="ltr"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white text-right"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">الاسم في قائمتك الخاصة (اختياري)</label>
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="مثلاً: أحمد محمد"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>

              {manualFeedback && (
                <p className="text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                  {manualFeedback}
                </p>
              )}

              <button
                type="submit"
                disabled={addingManual}
                className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
              >
                {addingManual ? 'جاري البحث الآمن بالبصمة المشفرة...' : 'تحقق وإضافة للقائمة المعزولة'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
