import React, { useState, useEffect, useRef } from "react";
import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  orderBy,
  serverTimestamp,
  writeBatch
} from "firebase/firestore";
import { db, OperationType, handleFirestoreError } from "../firebase";
import { UserProfile, Category, AppConfig, Message } from "../types";
import { 
  ShieldAlert, 
  ShieldCheck, 
  BookOpen, 
  Bot, 
  Image as ImageIcon, 
  Trash2, 
  Plus, 
  RotateCw, 
  Check, 
  Users, 
  MessageSquare, 
  ArrowLeft,
  X,
  Send,
  Sparkles,
  ExternalLink,
  Search,
  ZoomIn,
  ZoomOut,
  Download,
  AlertTriangle,
  Smile,
  Clock,
  Phone,
  Mail,
  Smartphone,
  Globe,
  Sliders,
  CheckCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Sparkle
} from "lucide-react";

interface AdminPanelProps {
  adminEmail: string;
  onLogout: () => void;
  onTogglePreview: () => void;
}

export const AGENT_MOOD_OPTIONS = [
  { id: "sexy_flirty", label: "Sexy & Flirty ❤️ 😉", shortLabel: "Sexy & Flirty", desc: "Sweet, flirty, romantic pet names (jaan, sweetheart)", badgeClass: "bg-rose-50 text-rose-700 border-rose-200" },
  { id: "sweet_friendly", label: "Sweet & Friendly 😊 🌸", shortLabel: "Sweet & Friendly", desc: "Warm, supportive, polite friendly sister/helper vibe", badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { id: "professional", label: "Professional & Polite 🙏", shortLabel: "Professional", desc: "Formal respectful corporate customer support executive", badgeClass: "bg-blue-50 text-blue-700 border-blue-200" },
  { id: "witty", label: "Witty & Cheerful 😎 🚀", shortLabel: "Witty & Cheerful", desc: "Energetic, humorous, engaging fast problem solver", badgeClass: "bg-purple-50 text-purple-700 border-purple-200" },
  { id: "strict", label: "Strict Audit 👮 ⚖️", shortLabel: "Strict Audit", desc: "Firm security verification & fraud prevention audit", badgeClass: "bg-amber-50 text-amber-800 border-amber-200" }
];

const QUICK_REPLIES = [
  "✅ Paisa 5-10 min me wallet me credit ho jayega.",
  "📸 Kripya clear UTR number & payment slip upload kijiye.",
  "⏳ Transaction verification in progress hai, thoda wait karein.",
  "🛡️ Aapka account bilkul safe aur verified hai.",
  "👍 Issue successfully resolve ho gaya hai. Balance check karein!",
  "🙏 RozPlay Live Support me sampark karne ke liye dhanyawad."
];

const EMOJI_LIST = ["✅", "💰", "📸", "🙏", "⏳", "😊", "🚨", "💳", "👍", "❤️"];

const compressImageBase64 = (base64Str: string, maxW = 200, maxH = 200, quality = 0.7): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxW) {
          height = Math.round((height * maxW) / width);
          width = maxW;
        }
      } else {
        if (height > maxH) {
          width = Math.round((width * maxH) / height);
          height = maxH;
        }
      }

      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
      }

      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      resolve(base64Str);
    };
    img.src = base64Str;
  });
};

export default function AdminPanel({ adminEmail, onLogout, onTogglePreview }: AdminPanelProps) {
  // Tabs: users (Live Chat Portal), flagged (Police/Cyber Alerts), screenshots (Payment Proofs), knowledge (FAQ), bot (Persona Settings)
  const [activeTab, setActiveTab] = useState<"users" | "flagged" | "screenshots" | "knowledge" | "bot">("users");
  
  // Real-time collections
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [selectedUserProfile, setSelectedUserProfile] = useState<UserProfile | null>(null);
  const [userMessages, setUserMessages] = useState<Message[]>([]);
  const [screenshots, setScreenshots] = useState<{ messageId: string; mediaUrl: string; timestamp: any; text?: string }[]>([]);
  
  // Search and Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [userFilter, setUserFilter] = useState<"all" | "active" | "screenshots" | "flagged" | "suspended">("all");
  
  // Categories state
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCatName, setNewCatName] = useState("");
  const [newCatText, setNewCatText] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [editingCatText, setEditingCatText] = useState("");

  // Bot Config state
  const [botConfig, setBotConfig] = useState<AppConfig>({
    botName: "Priya (Live Support)",
    botAvatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
    mood: "sexy_flirty",
    agents: []
  });

  // Custom Support Agents Pool states (with Tone & Style selection)
  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentAvatar, setNewAgentAvatar] = useState("");
  const [newAgentRole, setNewAgentRole] = useState("VIP Live Support");
  const [newAgentMood, setNewAgentMood] = useState<string>("sexy_flirty");
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [editingAgentName, setEditingAgentName] = useState("");
  const [editingAgentAvatar, setEditingAgentAvatar] = useState("");
  const [editingAgentRole, setEditingAgentRole] = useState("");
  const [editingAgentMood, setEditingAgentMood] = useState<string>("sexy_flirty");
  const [isCompressingAgentAvatar, setIsCompressingAgentAvatar] = useState(false);
  const agentFileInputRef = useRef<HTMLInputElement>(null);

  // Chat portal composer states
  const [adminReplyText, setAdminReplyText] = useState("");
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  
  // Lightbox modal for full screenshot viewing & deletion
  const [activeLightboxImage, setActiveLightboxImage] = useState<{ url: string; msgId?: string; userId?: string } | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);

  // Slide menu state & Chat reading layout state
  const [isSlideMenuOpen, setIsSlideMenuOpen] = useState(true);
  const [chatReadingMode, setChatReadingMode] = useState<"standard" | "wide">("standard");

  // Confirm delete modal state
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<{
    type: "chat" | "message" | "screenshot" | "alert";
    userId?: string;
    messageId?: string;
    label: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [loading, setLoading] = useState(true);

  // References
  const messageEndRef = useRef<HTMLDivElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);

  // Load static config and collections
  useEffect(() => {
    const backupAdminTimer = setTimeout(() => {
      setLoading(false);
    }, 3200);

    // 1. Subscribe to app config
    const configRef = doc(db, "app_config", "settings");
    const unsubConfig = onSnapshot(configRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as AppConfig;
        setBotConfig({
          botName: data.botName || "Priya (Live Support)",
          botAvatarUrl: data.botAvatarUrl || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
          mood: data.mood || "sexy_flirty",
          agents: data.agents || []
        });
      } else {
        setDoc(doc(db, "app_config", "settings"), {
          botName: "Priya (Live Support)",
          botAvatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
          mood: "sexy_flirty",
          agents: []
        }).catch(err => console.error("Error seeding config:", err));
      }
    }, (err) => {
      console.error("Config subscription error in AdminPanel:", err);
    });

    // 2. Subscribe to FAQ categories
    const categoriesCol = collection(db, "categories");
    const unsubCategories = onSnapshot(categoriesCol, (colSnap) => {
      const list: Category[] = [];
      colSnap.forEach((doc) => {
        list.push({ categoryId: doc.id, ...doc.data() } as Category);
      });
      setCategories(list);
    }, (err) => {
      console.error("Categories subscription error in AdminPanel:", err);
    });

    // 3. Subscribe to users profile list
    const usersCol = collection(db, "users");
    const unsubUsers = onSnapshot(usersCol, (colSnap) => {
      const list: UserProfile[] = [];
      colSnap.forEach((doc) => {
        list.push(doc.data() as UserProfile);
      });
      setUsers(list);
    }, (err) => {
      console.error("Users subscription error in AdminPanel:", err);
    });

    // 4. Subscribe to user conversations
    const conversationsCol = collection(db, "conversations");
    const unsubConversations = onSnapshot(conversationsCol, (colSnap) => {
      const list: any[] = [];
      colSnap.forEach((doc) => {
        list.push(doc.data());
      });
      setConversations(list);
      setLoading(false);
      clearTimeout(backupAdminTimer);
    }, (err) => {
      console.error("Conversations subscription error in AdminPanel:", err);
      setLoading(false);
      clearTimeout(backupAdminTimer);
    });

    return () => {
      unsubConfig();
      unsubCategories();
      unsubUsers();
      unsubConversations();
      clearTimeout(backupAdminTimer);
    };
  }, []);

  // Update selected user profile reference when users or selectedUser changes
  useEffect(() => {
    if (!selectedUser) {
      setSelectedUserProfile(null);
      return;
    }
    const found = users.find(u => u.userId === selectedUser);
    if (found) {
      setSelectedUserProfile(found);
    } else {
      // Create fallback profile from conversation
      const conv = conversations.find(c => c.userId === selectedUser);
      setSelectedUserProfile({
        userId: selectedUser,
        email: conv?.userEmail || selectedUser,
        displayName: conv?.userName || conv?.userEmail || "Customer",
        phone: conv?.userPhone || "",
        blocked: false,
        lastSeen: new Date().toISOString()
      });
    }
  }, [selectedUser, users, conversations]);

  // Listen to selected user's chat messages in real time
  useEffect(() => {
    if (!selectedUser) {
      setUserMessages([]);
      setScreenshots([]);
      return;
    }

    const messagesCol = collection(db, "conversations", selectedUser, "messages");
    const q = query(messagesCol, orderBy("timestamp", "asc"));
    
    const unsubMessages = onSnapshot(q, (colSnap) => {
      const list: Message[] = [];
      const images: { messageId: string; mediaUrl: string; timestamp: any; text?: string }[] = [];
      
      colSnap.forEach((doc) => {
        const msg = { messageId: doc.id, ...doc.data() } as Message;
        list.push(msg);
        if (msg.mediaUrl) {
          images.push({
            messageId: msg.messageId,
            mediaUrl: msg.mediaUrl,
            timestamp: msg.timestamp,
            text: msg.text
          });
        }
      });

      setUserMessages(list);
      setScreenshots(images);
      
      setTimeout(() => {
        messageEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    });

    return () => unsubMessages();
  }, [selectedUser]);

  // Filtered users list based on search and selected tab / filter
  const filteredUserItems = users.filter((u) => {
    const conv = conversations.find(c => c.userId === u.userId);
    const searchMatch = !searchQuery.trim() || 
      (u.displayName && u.displayName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (u.email && u.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (u.phone && u.phone.includes(searchQuery)) ||
      (u.userId && u.userId.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (conv?.lastMessage && conv.lastMessage.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!searchMatch) return false;

    if (userFilter === "active") return !u.blocked;
    if (userFilter === "suspended") return u.blocked;
    if (userFilter === "screenshots") return conv?.hasScreenshots;
    if (userFilter === "flagged") return conv?.flaggedPolice;
    return true;
  });

  // Block or unblock a user profile
  const handleToggleBlock = async (userId: string, currentStatus: boolean) => {
    try {
      const userRef = doc(db, "users", userId);
      await updateDoc(userRef, { blocked: !currentStatus });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    }
  };

  // Send admin manual reply directly to user
  const handleAdminSend = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    const textToSend = customText || adminReplyText;
    if (!selectedUser || !textToSend.trim() || isSendingReply) return;

    setIsSendingReply(true);
    setAdminReplyText("");
    setShowEmojiPicker(false);

    try {
      const messagesCol = collection(db, "conversations", selectedUser, "messages");
      const msgId = "admin_" + Date.now();
      
      await setDoc(doc(messagesCol, msgId), {
        messageId: msgId,
        sender: "bot", // Rendered as support agent response in customer's live chat
        text: textToSend.trim(),
        timestamp: serverTimestamp()
      });

      // Update parent conversation meta node
      const convRef = doc(db, "conversations", selectedUser);
      await setDoc(convRef, {
        lastMessage: textToSend.trim().substring(0, 120),
        updatedAt: serverTimestamp()
      }, { merge: true });

      setTimeout(() => {
        messageEndRef.current?.scrollIntoView({ behavior: "smooth" });
        replyInputRef.current?.focus();
      }, 100);

    } catch (err) {
      console.error("Admin send failed:", err);
      setAdminReplyText(textToSend);
    } finally {
      setIsSendingReply(false);
    }
  };

  // DELETE OPERATIONS:

  // 1. Delete a single message from chat
  const executeDeleteMessage = async (msgId: string) => {
    if (!selectedUser) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, "conversations", selectedUser, "messages", msgId));
      
      // If active lightbox was this message, close it
      if (activeLightboxImage?.msgId === msgId) {
        setActiveLightboxImage(null);
      }
      setDeleteConfirmTarget(null);
    } catch (err) {
      console.error("Failed to delete message:", err);
    } finally {
      setIsDeleting(false);
    }
  };

  // 2. Delete entire user chat / conversation history & remove from slide menu
  const executeDeleteWholeChat = async (userId: string) => {
    setIsDeleting(true);
    try {
      // 1. Get all messages under this conversation
      const messagesSnap = await getDocs(collection(db, "conversations", userId, "messages"));
      const batch = writeBatch(db);
      
      messagesSnap.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      
      // 2. Delete parent conversation doc
      batch.delete(doc(db, "conversations", userId));

      // 3. Delete user profile doc so they are completely removed from slide menu
      batch.delete(doc(db, "users", userId));

      await batch.commit();

      // 4. Instant UI update in slide menu & chat viewport
      setUsers(prev => prev.filter(u => u.userId !== userId));
      setConversations(prev => prev.filter(c => c.userId !== userId));
      if (selectedUser === userId) {
        setSelectedUser(null);
        setSelectedUserProfile(null);
        setUserMessages([]);
        setScreenshots([]);
      }
      setDeleteConfirmTarget(null);
    } catch (err) {
      console.error("Failed to delete conversation & user:", err);
    } finally {
      setIsDeleting(false);
    }
  };

  // 3. Delete Payment Screenshot (either specific message or media in message)
  const executeDeleteScreenshot = async (userId: string, msgId: string) => {
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, "conversations", userId, "messages", msgId));
      
      // Check if any other screenshots remain
      const remaining = screenshots.filter(s => s.messageId !== msgId);
      if (remaining.length === 0) {
        await updateDoc(doc(db, "conversations", userId), {
          hasScreenshots: false,
          lastScreenshot: null
        }).catch(() => {});
      }

      if (activeLightboxImage?.msgId === msgId) {
        setActiveLightboxImage(null);
      }
      setDeleteConfirmTarget(null);
    } catch (err) {
      console.error("Failed to delete screenshot:", err);
    } finally {
      setIsDeleting(false);
    }
  };

  // 4. Dismiss / Clear Police & Cyber Alert
  const handleDismissPoliceAlert = async (userId: string) => {
    try {
      const convRef = doc(db, "conversations", userId);
      await updateDoc(convRef, {
        flaggedPolice: false,
        policeMentionsCount: 0
      });
      setDeleteConfirmTarget(null);
    } catch (err) {
      console.error("Failed to clear police alert:", err);
    }
  };

  // 5. Add/Edit Category Handlers
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim() || !newCatText.trim()) return;
    try {
      const id = "cat_" + Date.now();
      await setDoc(doc(db, "categories", id), {
        categoryId: id,
        name: newCatName.trim(),
        infoText: newCatText.trim()
      });
      setNewCatName("");
      setNewCatText("");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, "categories");
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await deleteDoc(doc(db, "categories", id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
    }
  };

  const handleSaveEditCategory = async (id: string) => {
    if (!editingCatName.trim() || !editingCatText.trim()) return;
    try {
      await updateDoc(doc(db, "categories", id), {
        name: editingCatName.trim(),
        infoText: editingCatText.trim()
      });
      setEditingCatId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `categories/${id}`);
    }
  };

  // Add agent to pool with selected tone & style
  const handleAddAgent = async () => {
    if (!newAgentName.trim()) return;
    const pool = botConfig.agents || [];
    if (pool.length >= 10) {
      alert("Maximum 10 support agents allowed in the pool!");
      return;
    }

    const defaultAvatar = "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150";
    const newAgent = {
      id: "agent_" + Date.now(),
      name: newAgentName.trim(),
      avatarUrl: newAgentAvatar.trim() || defaultAvatar,
      role: newAgentRole.trim() || "VIP Live Support",
      mood: newAgentMood || "sexy_flirty"
    };

    const updatedPool = [...pool, newAgent];
    setBotConfig({ 
      ...botConfig, 
      agents: updatedPool,
      botName: updatedPool[0]?.name || newAgent.name,
      botAvatarUrl: updatedPool[0]?.avatarUrl || newAgent.avatarUrl,
      mood: updatedPool[0]?.mood || newAgent.mood
    });
    setNewAgentName("");
    setNewAgentAvatar("");
    setNewAgentRole("VIP Live Support");
    setNewAgentMood("sexy_flirty");

    try {
      const primary = updatedPool[0];
      await setDoc(doc(db, "app_config", "settings"), {
        agents: updatedPool,
        botName: primary.name,
        botAvatarUrl: primary.avatarUrl,
        mood: primary.mood || "sexy_flirty"
      }, { merge: true });
    } catch (err) {
      console.error("Failed to update agents pool:", err);
    }
  };

  // Instant tone & style (mood) changer for individual agent
  const handleUpdateAgentMood = async (agentId: string, newMood: string) => {
    const pool = botConfig.agents || [];
    const updatedPool = pool.map(a => a.id === agentId ? { ...a, mood: newMood } : a);
    const primary = updatedPool[0];
    setBotConfig({ 
      ...botConfig, 
      agents: updatedPool,
      mood: primary ? (primary.mood || newMood) : newMood
    });
    try {
      await setDoc(doc(db, "app_config", "settings"), {
        agents: updatedPool,
        ...(primary ? { mood: primary.mood || newMood } : {})
      }, { merge: true });
    } catch (err) {
      console.error("Failed to update agent tone/mood:", err);
    }
  };

  // Save edited agent details
  const handleSaveEditAgent = async (agentId: string) => {
    if (!editingAgentName.trim()) return;
    const pool = botConfig.agents || [];
    const updatedPool = pool.map(a => a.id === agentId ? {
      ...a,
      name: editingAgentName.trim(),
      avatarUrl: editingAgentAvatar.trim() || a.avatarUrl,
      role: editingAgentRole.trim() || a.role || "VIP Live Support",
      mood: editingAgentMood || a.mood || "sexy_flirty"
    } : a);

    const primary = updatedPool[0];
    setBotConfig({ 
      ...botConfig, 
      agents: updatedPool,
      ...(primary ? {
        botName: primary.name,
        botAvatarUrl: primary.avatarUrl,
        mood: primary.mood || "sexy_flirty"
      } : {})
    });
    setEditingAgentId(null);
    try {
      await setDoc(doc(db, "app_config", "settings"), {
        agents: updatedPool,
        ...(primary ? {
          botName: primary.name,
          botAvatarUrl: primary.avatarUrl,
          mood: primary.mood || "sexy_flirty"
        } : {})
      }, { merge: true });
    } catch (err) {
      console.error("Failed to save agent edit:", err);
    }
  };

  const handleDeleteAgent = async (agentId: string) => {
    const pool = botConfig.agents || [];
    const updatedPool = pool.filter(a => a.id !== agentId);
    const primary = updatedPool[0];
    setBotConfig({ 
      ...botConfig, 
      agents: updatedPool,
      ...(primary ? {
        botName: primary.name,
        botAvatarUrl: primary.avatarUrl,
        mood: primary.mood || "sexy_flirty"
      } : {})
    });
    try {
      await setDoc(doc(db, "app_config", "settings"), {
        agents: updatedPool,
        ...(primary ? {
          botName: primary.name,
          botAvatarUrl: primary.avatarUrl,
          mood: primary.mood || "sexy_flirty"
        } : {})
      }, { merge: true });
    } catch (err) {
      console.error("Failed to delete agent:", err);
    }
  };

  const handleAgentFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsCompressingAgentAvatar(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = reader.result as string;
        const compressed = await compressImageBase64(base64, 180, 180, 0.75);
        setNewAgentAvatar(compressed);
        setIsCompressingAgentAvatar(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error("Image upload compression failed:", err);
      setIsCompressingAgentAvatar(false);
    }
  };

  return (
    <div className="h-screen h-[100dvh] flex flex-col bg-[#f0f2f5] text-[#111b21] font-sans antialiased overflow-hidden select-none" id="master-admin-root">
      {/* TOP MASTER HEADER */}
      <header className="bg-[#008069] text-white px-4 sm:px-6 py-3 shrink-0 flex items-center justify-between shadow-sm z-20 border-b border-[#00705b]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center border border-white/20 shadow-inner shrink-0">
            <MessageSquare size={20} className="text-white" fill="currentColor" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight leading-none text-white">
                RozPlay Live Support Master Admin
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 bg-[#00a884] text-white text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border border-emerald-300/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-100 animate-pulse"></span>
                24/7 LIVE
              </span>
            </div>
            <p className="text-[11px] text-emerald-100 font-medium mt-0.5">
              Admin: <span className="font-mono text-white">{adminEmail}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button 
            type="button"
            onClick={onTogglePreview}
            className="bg-white/10 hover:bg-white/20 active:scale-95 text-white font-bold px-3 sm:px-4 py-2 rounded-xl transition-all text-xs flex items-center gap-1.5 cursor-pointer border border-white/20 shadow-xs"
            title="Preview standard customer view"
          >
            <Bot size={15} />
            <span className="hidden md:inline">Simulate Customer Chat</span>
          </button>
          
          <button 
            type="button"
            onClick={onLogout}
            className="bg-[#004d3e] hover:bg-[#003c30] text-emerald-100 hover:text-white px-3 sm:px-3.5 py-2 rounded-xl transition-all text-xs font-semibold cursor-pointer border border-[#005c4b]"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* NAVIGATION TABS BAR */}
      <nav className="bg-white border-b border-slate-200/90 px-3 sm:px-6 py-2 flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto custom-sidebar-scrollbar z-10 shadow-xs">
        <button
          type="button"
          onClick={() => {
            setActiveTab("users");
            setSelectedUser(null);
          }}
          className={`py-2 px-3 sm:px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === "users" 
              ? "bg-[#008069] text-white shadow-xs" 
              : "text-[#54656f] hover:bg-[#f0f2f5] hover:text-[#111b21]"
          }`}
        >
          <MessageSquare size={16} />
          <span>Live Chat Portal</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${activeTab === "users" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>
            {users.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("flagged");
            setSelectedUser(null);
          }}
          className={`py-2 px-3 sm:px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === "flagged" 
              ? "bg-amber-600 text-white shadow-xs" 
              : "text-[#54656f] hover:bg-[#f0f2f5] hover:text-[#111b21]"
          }`}
        >
          <ShieldAlert size={16} className={conversations.some(c => c.flaggedPolice) ? "text-amber-300 animate-pulse" : ""} />
          <span>Police & Cyber Alerts</span>
          {conversations.filter(c => c.flaggedPolice).length > 0 && (
            <span className="bg-rose-500 text-white text-[10px] px-2 py-0.2 rounded-full font-mono font-bold animate-pulse">
              {conversations.filter(c => c.flaggedPolice).length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("screenshots");
            setSelectedUser(null);
          }}
          className={`py-2 px-3 sm:px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === "screenshots" 
              ? "bg-indigo-600 text-white shadow-xs" 
              : "text-[#54656f] hover:bg-[#f0f2f5] hover:text-[#111b21]"
          }`}
        >
          <ImageIcon size={16} />
          <span>Payment Proofs</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${activeTab === "screenshots" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>
            {conversations.filter(c => c.hasScreenshots).length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("knowledge");
            setSelectedUser(null);
          }}
          className={`py-2 px-3 sm:px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === "knowledge" 
              ? "bg-[#008069] text-white shadow-xs" 
              : "text-[#54656f] hover:bg-[#f0f2f5] hover:text-[#111b21]"
          }`}
        >
          <BookOpen size={16} />
          <span>Knowledge FAQ ({categories.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("bot");
            setSelectedUser(null);
          }}
          className={`py-2 px-3 sm:px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === "bot" 
              ? "bg-[#008069] text-white shadow-xs" 
              : "text-[#54656f] hover:bg-[#f0f2f5] hover:text-[#111b21]"
          }`}
        >
          <Sliders size={16} />
          <span>Persona & Tone</span>
        </button>
      </nav>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex min-h-0 overflow-hidden relative">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500 animate-pulse">
            <RotateCw className="animate-spin text-[#008069]" size={36} />
            <p className="text-xs font-mono font-bold tracking-wider uppercase text-slate-500">Loading Support Portal Database...</p>
          </div>
        ) : (
          <>
            {/* ========================================================================= */}
            {/* TAB 1: MASTER LIVE CHAT PORTAL WITH SLIDE MENU & SPACIOUS VIEWPORT        */}
            {/* ========================================================================= */}
            {activeTab === "users" && (
              <div className="flex-1 flex h-full min-h-0 w-full overflow-hidden relative">
                
                {/* ----------------------------------------------------------------------- */}
                {/* MOBILE SLIDE-OVER DRAWER BACKDROP (when drawer is open on small screens) */}
                {/* ----------------------------------------------------------------------- */}
                {isSlideMenuOpen && selectedUser && (
                  <div 
                    className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden transition-opacity"
                    onClick={() => setIsSlideMenuOpen(false)}
                    aria-label="Close Slide Menu"
                  />
                )}

                {/* ----------------------------------------------------------------------- */}
                {/* LEFT: SLIDE MENU / CONVERSATIONS SIDEBAR                                */}
                {/* ----------------------------------------------------------------------- */}
                <div 
                  className={`
                    ${/* Mobile: drawer overlay if user selected, or full screen if no user selected */ ""}
                    ${selectedUser 
                      ? isSlideMenuOpen 
                        ? "fixed inset-y-0 left-0 z-50 w-[88vw] max-w-[360px] shadow-2xl bg-white flex flex-col h-full lg:relative lg:z-auto lg:shadow-none transition-all duration-300 ease-in-out" 
                        : "hidden lg:flex"
                      : "w-full lg:w-[340px] xl:w-[380px] flex flex-col h-full bg-white transition-all duration-300 ease-in-out"
                    }
                    ${/* Desktop: collapsible sidebar */ ""}
                    ${isSlideMenuOpen 
                      ? "lg:w-[340px] xl:w-[380px] lg:border-r lg:border-slate-200 shrink-0 opacity-100" 
                      : "lg:w-0 lg:overflow-hidden lg:border-none lg:opacity-0 lg:pointer-events-none shrink-0"
                    }
                  `}
                >
                  {/* Slide Menu Header with Collapse Button */}
                  <div className="p-3.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/80">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-[#008069]/10 text-[#008069] flex items-center justify-center font-bold">
                        <MessageSquare size={16} />
                      </div>
                      <div>
                        <h2 className="font-bold text-xs sm:text-sm text-[#111b21]">Conversations</h2>
                        <p className="text-[10px] text-slate-500 font-mono">{filteredUserItems.length} active chats</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {/* Collapse / Close Menu Button */}
                      <button
                        type="button"
                        onClick={() => setIsSlideMenuOpen(false)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-700 transition-colors cursor-pointer"
                        title="Close Slide Menu"
                      >
                        <PanelLeftClose size={16} className="hidden lg:block" />
                        <X size={16} className="lg:hidden" />
                      </button>
                    </div>
                  </div>

                  {/* Search and Filters */}
                  <div className="p-3 border-b border-slate-100 flex flex-col gap-2 bg-slate-50/40">
                    <div className="relative">
                      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search chats, name, phone..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs text-[#111b21] focus:outline-none focus:border-[#008069] focus:ring-1 focus:ring-[#008069] placeholder:text-slate-400 font-medium"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    {/* Filter Pills */}
                    <div className="flex items-center gap-1 overflow-x-auto custom-sidebar-scrollbar pb-0.5">
                      <button
                        type="button"
                        onClick={() => setUserFilter("all")}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                          userFilter === "all" ? "bg-[#008069] text-white shadow-2xs" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        All ({users.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setUserFilter("screenshots")}
                        className={`text-[11px] font-bold px-2 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                          userFilter === "screenshots" ? "bg-indigo-600 text-white shadow-2xs" : "bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50"
                        }`}
                      >
                        📷 Proofs ({conversations.filter(c => c.hasScreenshots).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setUserFilter("flagged")}
                        className={`text-[11px] font-bold px-2 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                          userFilter === "flagged" ? "bg-amber-600 text-white shadow-2xs" : "bg-white text-amber-700 border border-amber-200 hover:bg-amber-50"
                        }`}
                      >
                        🚨 Flagged ({conversations.filter(c => c.flaggedPolice).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setUserFilter("suspended")}
                        className={`text-[11px] font-bold px-2 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                          userFilter === "suspended" ? "bg-rose-600 text-white shadow-2xs" : "bg-white text-rose-700 border border-rose-200 hover:bg-rose-50"
                        }`}
                      >
                        Suspended ({users.filter(u => u.blocked).length})
                      </button>
                    </div>
                  </div>

                  {/* Users Scroll List */}
                  <div className="flex-1 overflow-y-auto custom-sidebar-scrollbar divide-y divide-slate-100">
                    {filteredUserItems.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
                        <Users size={32} className="text-slate-300" />
                        <p className="text-xs font-semibold">No matching conversations found.</p>
                      </div>
                    ) : (
                      filteredUserItems.map((profile) => {
                        const conv = conversations.find(c => c.userId === profile.userId);
                        const isSelected = selectedUser === profile.userId;
                        const isBlocked = profile.blocked;
                        const displayName = profile.displayName || profile.email || "Customer";
                        const hasProof = conv?.hasScreenshots;
                        const isFlagged = conv?.flaggedPolice;

                        return (
                          <div
                            key={profile.userId}
                            onClick={() => {
                              setSelectedUser(profile.userId);
                              // On mobile, auto-close slide drawer after selection
                              if (window.innerWidth < 1024) {
                                setIsSlideMenuOpen(false);
                              }
                            }}
                            className={`p-3 sm:p-3.5 flex items-start gap-3 cursor-pointer transition-all border-l-4 group relative ${
                              isSelected
                                ? "bg-[#e8f5f1] border-[#008069]"
                                : "border-transparent hover:bg-[#f8f9fa]"
                            }`}
                          >
                            {/* Avatar */}
                            <div className="relative shrink-0">
                              <div className="w-10 h-10 rounded-full bg-[#008069]/10 text-[#008069] border border-[#008069]/20 flex items-center justify-center font-bold text-sm uppercase">
                                {displayName.charAt(0)}
                              </div>
                              {isBlocked && (
                                <span className="absolute -bottom-1 -right-1 bg-rose-600 text-white rounded-full p-0.5 shadow-xs" title="Suspended">
                                  <ShieldAlert size={11} />
                                </span>
                              )}
                              {isFlagged && !isBlocked && (
                                <span className="absolute -bottom-1 -right-1 bg-amber-500 text-white rounded-full p-0.5 shadow-xs" title="Police alert flagged">
                                  <AlertTriangle size={11} />
                                </span>
                              )}
                            </div>

                            {/* Info */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-0.5">
                                <span className={`font-bold text-xs sm:text-sm truncate block max-w-[150px] ${isSelected ? "text-[#008069]" : "text-[#111b21]"}`}>
                                  {displayName}
                                </span>
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] text-slate-400 font-mono shrink-0">
                                    {conv?.updatedAt && typeof conv.updatedAt.seconds === "number"
                                      ? new Date(conv.updatedAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                      : "Active"}
                                  </span>
                                  {/* Quick Delete Chat Trigger in Slide Menu */}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDeleteConfirmTarget({
                                        type: "chat",
                                        userId: profile.userId,
                                        label: `all chat messages & remove ${displayName} from slide menu`
                                      });
                                    }}
                                    className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors opacity-80 sm:opacity-0 group-hover:opacity-100 cursor-pointer"
                                    title="Delete Chat & Remove from Slide Menu"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>

                              <p className="text-xs text-slate-500 truncate font-normal leading-tight mb-1.5">
                                {conv?.lastMessage ? conv.lastMessage : <span className="italic text-slate-400">No messages yet</span>}
                              </p>

                              {/* Badges */}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {profile.phone && (
                                  <span className="text-[10px] text-slate-600 font-mono flex items-center gap-0.5">
                                    <Phone size={10} className="text-slate-400" />
                                    {profile.phone}
                                  </span>
                                )}
                                {hasProof && (
                                  <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-bold px-1.5 py-0.2 rounded-md flex items-center gap-0.5">
                                    📷 Slip
                                  </span>
                                )}
                                {isFlagged && (
                                  <span className="bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-bold px-1.5 py-0.2 rounded-md flex items-center gap-0.5">
                                    🚨 Alert
                                  </span>
                                )}
                                {isBlocked && (
                                  <span className="bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-bold px-1.5 py-0.2 rounded-md">
                                    Suspended
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* ----------------------------------------------------------------------- */}
                {/* RIGHT: ACTIVE CHAT ROOM & MODERATION PORTAL (SPACIOUS & ERGONOMIC)      */}
                {/* ----------------------------------------------------------------------- */}
                <div className={`flex-1 flex flex-col h-full min-h-0 bg-[#efeae2] relative ${!selectedUser ? "hidden lg:flex" : "flex"}`}>
                  {selectedUser && selectedUserProfile ? (
                    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden">
                      
                      {/* Active Chat Header */}
                      <div className="bg-[#f0f2f5] px-3 sm:px-5 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 z-10 shadow-2xs">
                        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                          {/* Mobile Back to List Button */}
                          <button
                            type="button"
                            onClick={() => setSelectedUser(null)}
                            className="lg:hidden p-2 rounded-xl hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                            title="Back to conversations list"
                          >
                            <ArrowLeft size={18} />
                          </button>

                          {/* Slide Menu Toggle Button (Opens/Closes the conversations drawer) */}
                          <button
                            type="button"
                            onClick={() => setIsSlideMenuOpen(prev => !prev)}
                            className={`p-2 rounded-xl border transition-all flex items-center gap-1.5 cursor-pointer text-xs font-bold shadow-2xs ${
                              isSlideMenuOpen 
                                ? "bg-white text-[#008069] border-[#008069]/30 hover:bg-[#e8f5f1]" 
                                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                            }`}
                            title={isSlideMenuOpen ? "Hide slide menu" : "Show slide menu (Conversations)"}
                          >
                            {isSlideMenuOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                            <span className="hidden md:inline">{isSlideMenuOpen ? "Hide Menu" : "Slide Menu"}</span>
                          </button>

                          {/* User Avatar */}
                          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#008069] text-white flex items-center justify-center font-bold text-sm uppercase shrink-0 shadow-xs">
                            {(selectedUserProfile.displayName || selectedUserProfile.email || "C").charAt(0)}
                          </div>

                          {/* User Details */}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="font-bold text-xs sm:text-sm text-[#111b21] truncate max-w-[150px] sm:max-w-[280px]">
                                {selectedUserProfile.displayName || selectedUserProfile.email || "Customer"}
                              </h3>
                              {selectedUserProfile.blocked ? (
                                <span className="bg-rose-100 text-rose-700 text-[10px] font-bold px-2 py-0.2 rounded-full uppercase border border-rose-200 shrink-0">
                                  Suspended
                                </span>
                              ) : (
                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.2 rounded-full uppercase border border-emerald-200 shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] sm:text-[11px] text-slate-500 truncate flex items-center gap-1.5 font-mono">
                              <span>UID: {selectedUser.substring(0, 8)}...</span>
                              {selectedUserProfile.phone && <span>• 📞 {selectedUserProfile.phone}</span>}
                            </p>
                          </div>
                        </div>

                        {/* Top Action Controls (Reading Mode, Clear Alert, Suspend, Delete Chat) */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Reading Mode Width Toggle (Standard Focused vs Wide) */}
                          <button
                            type="button"
                            onClick={() => setChatReadingMode(prev => prev === "standard" ? "wide" : "standard")}
                            className="hidden sm:flex p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors text-xs font-bold items-center gap-1 cursor-pointer shadow-2xs"
                            title={chatReadingMode === "standard" ? "Expand chat viewport width" : "Switch to focused comfortable reading view"}
                          >
                            {chatReadingMode === "standard" ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
                            <span className="hidden xl:inline">{chatReadingMode === "standard" ? "Expand" : "Focus"}</span>
                          </button>

                          {/* Clear police alert button if conversation is flagged */}
                          {conversations.find(c => c.userId === selectedUser)?.flaggedPolice && (
                            <button
                              type="button"
                              onClick={() => handleDismissPoliceAlert(selectedUser)}
                              className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                              title="Clear Cyber/Police alert flag"
                            >
                              <ShieldCheck size={14} className="text-amber-700" />
                              <span className="hidden sm:inline">Clear Alert</span>
                            </button>
                          )}

                          {/* Suspend / Activate Account toggle */}
                          <button
                            type="button"
                            onClick={() => handleToggleBlock(selectedUser, selectedUserProfile.blocked)}
                            className={`text-xs font-bold px-2.5 sm:px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-xs ${
                              selectedUserProfile.blocked
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                : "bg-white hover:bg-rose-50 text-rose-600 border border-rose-200"
                            }`}
                            title={selectedUserProfile.blocked ? "Re-activate account" : "Suspend account"}
                          >
                            {selectedUserProfile.blocked ? (
                              <>
                                <ShieldCheck size={14} />
                                <span className="hidden md:inline">Activate</span>
                              </>
                            ) : (
                              <>
                                <ShieldAlert size={14} />
                                <span className="hidden md:inline">Suspend</span>
                              </>
                            )}
                          </button>

                          {/* Delete Whole Chat History Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteConfirmTarget({
                                type: "chat",
                                userId: selectedUser,
                                label: `all messages for ${selectedUserProfile.displayName || selectedUserProfile.email || "this user"}`
                              });
                            }}
                            className="bg-white hover:bg-rose-50 text-rose-600 hover:text-rose-700 border border-slate-200 hover:border-rose-200 p-2 sm:px-2.5 rounded-xl transition-all shadow-xs cursor-pointer flex items-center gap-1 text-xs font-bold"
                            title="Delete whole chat history"
                          >
                            <Trash2 size={14} />
                            <span className="hidden md:inline">Delete Chat</span>
                          </button>
                        </div>
                      </div>

                      {/* Chat Messages Log Area (Spacious & Centered with High Readability) */}
                      <div className="flex-1 p-3 sm:p-5 overflow-y-auto custom-chat-scrollbar flex flex-col justify-start min-h-0">
                        <div className={`mx-auto w-full flex flex-col gap-3.5 ${chatReadingMode === "wide" ? "max-w-5xl" : "max-w-3xl"}`}>
                          {userMessages.length === 0 ? (
                            <div className="my-auto text-center p-8 bg-white/80 backdrop-blur-xs border border-slate-200 rounded-3xl max-w-md mx-auto shadow-xs">
                              <MessageSquare size={36} className="text-slate-400 mx-auto mb-2.5" />
                              <p className="font-bold text-sm text-[#111b21]">No messages in this chat session</p>
                              <p className="text-xs text-slate-500 mt-1 leading-relaxed">Send a reply below or choose a quick template to start assisting this customer.</p>
                            </div>
                          ) : (
                            userMessages.map((msg) => {
                              const isUsr = msg.sender === "user";
                              return (
                                <div
                                  key={msg.messageId}
                                  className={`flex flex-col group max-w-[88%] sm:max-w-[75%] md:max-w-[580px] ${
                                    isUsr ? "self-start items-start" : "self-end items-end"
                                  }`}
                                >
                                  <div
                                    className={`relative px-4 py-2.5 rounded-2xl text-xs sm:text-sm shadow-xs border transition-all ${
                                      isUsr
                                        ? "bg-white border-[#e9edef] text-[#111b21] rounded-tl-xs"
                                        : "bg-[#d9fdd3] border-[#c0ebd1] text-[#111b21] rounded-tr-xs"
                                    }`}
                                  >
                                    {/* Delete single message trigger (hover or tap) */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDeleteConfirmTarget({
                                          type: "message",
                                          userId: selectedUser,
                                          messageId: msg.messageId,
                                          label: "this message"
                                        });
                                      }}
                                      className="absolute -top-2 -right-2 bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 rounded-full p-1 shadow-xs opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer z-10"
                                      title="Delete this message"
                                    >
                                      <Trash2 size={11} />
                                    </button>

                                    {/* Attached Screenshot / Media Preview */}
                                    {msg.mediaUrl && (
                                      <div className="mb-2 max-w-[280px] sm:max-w-[340px] border border-slate-200 rounded-xl overflow-hidden bg-slate-900 shadow-xs relative group/img">
                                        <img 
                                          src={msg.mediaUrl} 
                                          alt="User Uploaded Slip" 
                                          className="w-full h-auto object-contain max-h-[260px] cursor-pointer hover:opacity-95 transition-opacity"
                                          onClick={() => setActiveLightboxImage({ url: msg.mediaUrl!, msgId: msg.messageId, userId: selectedUser })}
                                          referrerPolicy="no-referrer"
                                        />
                                        
                                        {/* Quick Hover Bar over screenshot */}
                                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 flex items-center justify-between text-white text-[11px] font-medium">
                                          <button
                                            type="button"
                                            onClick={() => setActiveLightboxImage({ url: msg.mediaUrl!, msgId: msg.messageId, userId: selectedUser })}
                                            className="flex items-center gap-1 bg-white/20 hover:bg-white/30 px-2 py-1 rounded-lg backdrop-blur-xs cursor-pointer font-bold"
                                          >
                                            <ZoomIn size={12} />
                                            <span>Zoom Slip</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setDeleteConfirmTarget({
                                                type: "screenshot",
                                                userId: selectedUser,
                                                messageId: msg.messageId,
                                                label: "this payment screenshot"
                                              });
                                            }}
                                            className="flex items-center gap-1 bg-rose-600/80 hover:bg-rose-600 px-2 py-1 rounded-lg backdrop-blur-xs cursor-pointer font-bold"
                                          >
                                            <Trash2 size={12} />
                                            <span>Delete</span>
                                          </button>
                                        </div>
                                      </div>
                                    )}

                                    <p className="whitespace-pre-line leading-relaxed break-words">{msg.text}</p>
                                  </div>

                                  {/* Timestamp & Sender info */}
                                  <div className="text-[10px] text-[#667781] mt-1 font-mono tracking-wide px-1 flex items-center gap-1.5 select-none">
                                    <span className="font-bold">{isUsr ? "Customer" : botConfig.botName}</span>
                                    <span>•</span>
                                    <span>
                                      {msg.timestamp && typeof msg.timestamp.seconds === 'number' 
                                        ? new Date(msg.timestamp.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) 
                                        : "Just now"}
                                    </span>
                                    {!isUsr && <CheckCheck size={13} className="text-[#53bdeb]" />}
                                  </div>
                                </div>
                              );
                            })
                          )}
                          <div ref={messageEndRef} />
                        </div>
                      </div>

                      {/* QUICK REPLY TEMPLATES PILLS BAR */}
                      <div className="bg-[#f0f2f5] px-3 sm:px-5 py-2.5 border-t border-slate-200/90 shrink-0">
                        <div className={`mx-auto w-full flex items-center gap-1.5 overflow-x-auto custom-sidebar-scrollbar ${chatReadingMode === "wide" ? "max-w-5xl" : "max-w-3xl"}`}>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono shrink-0 mr-1 flex items-center gap-1">
                            <Sparkles size={12} className="text-[#008069]" />
                            Quick Reply:
                          </span>
                          {QUICK_REPLIES.map((reply, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleAdminSend(undefined, reply)}
                              className="bg-white hover:bg-[#e8f5f1] hover:border-[#008069] hover:text-[#008069] text-slate-700 border border-slate-200 text-xs font-semibold px-3 py-1.5 rounded-xl whitespace-nowrap transition-all shadow-2xs shrink-0 cursor-pointer active:scale-95"
                            >
                              {reply}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* REPLY COMPOSER BAR (CENTERED & CLEAN) */}
                      <div className="bg-[#f0f2f5] p-3 sm:px-5 sm:py-3.5 border-t border-slate-200 shrink-0">
                        <div className={`mx-auto w-full flex flex-col gap-2 ${chatReadingMode === "wide" ? "max-w-5xl" : "max-w-3xl"}`}>
                          {showEmojiPicker && (
                            <div className="flex items-center gap-2 p-2 bg-white border border-slate-200 rounded-xl shadow-xs animate-fadeIn">
                              {EMOJI_LIST.map((emo) => (
                                <button
                                  key={emo}
                                  type="button"
                                  onClick={() => {
                                    setAdminReplyText(prev => prev + emo);
                                    setShowEmojiPicker(false);
                                    replyInputRef.current?.focus();
                                  }}
                                  className="text-lg p-1.5 hover:bg-slate-100 rounded-lg transition-transform active:scale-125 cursor-pointer"
                                >
                                  {emo}
                                </button>
                              ))}
                            </div>
                          )}

                          <form onSubmit={(e) => handleAdminSend(e)} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                              className="p-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-700 border border-slate-200 transition-colors cursor-pointer shadow-2xs"
                              title="Insert Emoji"
                            >
                              <Smile size={18} />
                            </button>

                            <input
                              ref={replyInputRef}
                              type="text"
                              value={adminReplyText}
                              onChange={(e) => setAdminReplyText(e.target.value)}
                              placeholder={`Reply to ${selectedUserProfile.displayName || "customer"} as ${botConfig.botName}...`}
                              className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-[#111b21] focus:outline-none focus:border-[#008069] focus:ring-1 focus:ring-[#008069] font-medium placeholder:text-slate-400 shadow-2xs"
                            />

                            <button
                              type="submit"
                              disabled={!adminReplyText.trim() || isSendingReply}
                              className="bg-[#008069] hover:bg-[#006e5a] disabled:opacity-40 text-white font-bold px-4 sm:px-5 py-2.5 rounded-xl transition-all shadow-xs shrink-0 cursor-pointer flex items-center gap-1.5"
                            >
                              {isSendingReply ? (
                                <RotateCw size={16} className="animate-spin" />
                              ) : (
                                <>
                                  <Send size={16} />
                                  <span className="hidden sm:inline">Send Reply</span>
                                </>
                              )}
                            </button>
                          </form>
                        </div>
                      </div>

                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-4 my-auto">
                      <div className="w-16 h-16 rounded-3xl bg-white border border-slate-200 flex items-center justify-center text-[#008069] shadow-sm">
                        <MessageSquare size={32} />
                      </div>
                      <div>
                        <h3 className="font-bold text-base text-[#111b21]">Select a conversation to reply</h3>
                        <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                          Yahan se aap kisi bhi customer ka live chat padh sakte hain, direct reply de sakte hain, payment screenshot verify kar sakte hain aur unwanted chat delete kar sakte hain.
                        </p>
                      </div>
                      {!isSlideMenuOpen && (
                        <button
                          type="button"
                          onClick={() => setIsSlideMenuOpen(true)}
                          className="bg-[#008069] hover:bg-[#006e5a] text-white font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                        >
                          <PanelLeftOpen size={16} />
                          <span>Open Slide Menu (Conversations)</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* ========================================================================= */}
            {/* TAB 2: POLICE & CYBER ALERTS MODERATION                                   */}
            {/* ========================================================================= */}
            {activeTab === "flagged" && (
              <div className="flex-1 p-4 sm:p-6 overflow-y-auto max-w-6xl mx-auto w-full flex flex-col gap-5">
                <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-start gap-3 shadow-xs">
                  <ShieldAlert size={24} className="text-amber-600 shrink-0 mt-0.5 animate-pulse" />
                  <div>
                    <h3 className="font-bold text-sm text-amber-900">Police & Cyber Alert Moderation Center</h3>
                    <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                      Jitne users ke messages me Police, Cyber Cell, Court ya FIR keywords trigger hote hain, wo automated list me yahan detect hote hain. Aap unki chat inspect karke alert clear ya delete kar sakte hain.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {conversations.filter(c => c.flaggedPolice).length === 0 ? (
                    <div className="col-span-full py-16 text-center bg-white border border-slate-200 rounded-2xl p-8">
                      <ShieldCheck size={48} className="text-emerald-500 mx-auto mb-3" />
                      <h4 className="font-bold text-sm text-slate-800">No active cyber / police alerts</h4>
                      <p className="text-xs text-slate-500 mt-1">All incoming conversations are clear of flagged keywords.</p>
                    </div>
                  ) : (
                    conversations.filter(c => c.flaggedPolice).map((conv) => {
                      const profile = users.find(u => u.userId === conv.userId);
                      return (
                        <div key={conv.userId} className="bg-white border border-amber-300 rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3">
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className="bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase flex items-center gap-1">
                                🚨 {conv.policeMentionsCount || 1} Keywords Detected
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                UID: {conv.userId.substring(0, 8)}...
                              </span>
                            </div>

                            <h4 className="font-bold text-sm text-[#111b21] truncate">
                              {profile?.displayName || conv.userEmail || conv.userId}
                            </h4>
                            {profile?.phone && (
                              <p className="text-xs text-slate-500 font-mono mt-0.5">📞 {profile.phone}</p>
                            )}

                            <div className="bg-slate-50 border border-slate-200/80 p-2.5 rounded-xl mt-2 text-xs text-slate-700 italic">
                              "{conv.lastMessage || 'Police keyword detected in conversation'}"
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedUser(conv.userId);
                                setActiveTab("users");
                              }}
                              className="flex-1 bg-[#008069] hover:bg-[#006e5a] text-white text-xs font-bold py-2 px-3 rounded-xl transition-all shadow-xs text-center cursor-pointer"
                            >
                              Open Live Chat
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDismissPoliceAlert(conv.userId)}
                              className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold py-2 px-3 rounded-xl transition-all cursor-pointer"
                              title="Dismiss and clear police alert flag"
                            >
                              Clear Alert
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* TAB 3: PAYMENT SCREENSHOTS GALLERY & PROOFS                               */}
            {/* ========================================================================= */}
            {activeTab === "screenshots" && (
              <div className="flex-1 p-4 sm:p-6 overflow-y-auto max-w-6xl mx-auto w-full flex flex-col gap-5">
                <div className="bg-indigo-50 border border-indigo-200 p-4 rounded-2xl flex items-start gap-3 shadow-xs">
                  <ImageIcon size={24} className="text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-sm text-indigo-900">Payment Proofs & Uploaded Transaction Screenshots</h3>
                    <p className="text-xs text-indigo-800 mt-1 leading-relaxed">
                      Yahan un sabhi customers ke payment slips aur screenshot proofs listed hain jinhone deposit confirmation ke liye images send kiye hain. Image par click karke zoom karein ya delete karein.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {conversations.filter(c => c.hasScreenshots).length === 0 ? (
                    <div className="col-span-full py-16 text-center bg-white border border-slate-200 rounded-2xl p-8">
                      <ImageIcon size={48} className="text-slate-300 mx-auto mb-3" />
                      <h4 className="font-bold text-sm text-slate-800">No payment screenshots uploaded yet</h4>
                      <p className="text-xs text-slate-500 mt-1">When users send payment slips in chat, they will appear here.</p>
                    </div>
                  ) : (
                    conversations.filter(c => c.hasScreenshots).map((conv) => {
                      const profile = users.find(u => u.userId === conv.userId);
                      return (
                        <div key={conv.userId} className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xs flex flex-col gap-3 group">
                          {conv.lastScreenshot && (
                            <div 
                              className="w-full aspect-video rounded-xl bg-slate-900 overflow-hidden relative cursor-pointer border border-slate-200"
                              onClick={() => setActiveLightboxImage({ url: conv.lastScreenshot, userId: conv.userId })}
                            >
                              <img 
                                src={conv.lastScreenshot} 
                                alt="Payment Proof" 
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white font-bold text-xs gap-1">
                                <ZoomIn size={16} />
                                <span>Click to Zoom</span>
                              </div>
                            </div>
                          )}

                          <div>
                            <h4 className="font-bold text-xs text-[#111b21] truncate">
                              {profile?.displayName || conv.userEmail || conv.userId}
                            </h4>
                            <p className="text-[11px] text-slate-500 font-mono">
                              {profile?.phone ? `📞 ${profile.phone}` : `UID: ${conv.userId.substring(0, 8)}...`}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedUser(conv.userId);
                                setActiveTab("users");
                              }}
                              className="flex-1 bg-[#008069] hover:bg-[#006e5a] text-white text-xs font-bold py-2 px-3 rounded-xl transition-all shadow-xs text-center cursor-pointer"
                            >
                              Open in Chat
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveLightboxImage({ url: conv.lastScreenshot, userId: conv.userId })}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                              title="Zoom Screenshot"
                            >
                              <ZoomIn size={16} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* TAB 4: KNOWLEDGE BASE (FAQ RESPONSES)                                     */}
            {/* ========================================================================= */}
            {activeTab === "knowledge" && (
              <div className="flex-1 p-4 sm:p-6 overflow-y-auto max-w-4xl mx-auto w-full flex flex-col gap-6">
                <div className="bg-white border border-slate-200/90 p-5 rounded-2xl shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                    <div>
                      <h3 className="font-bold text-sm text-[#111b21]">Add New Knowledge Topic (FAQ)</h3>
                      <p className="text-xs text-slate-500 mt-0.5">Define standard help topic questions and answers for fast executive lookup.</p>
                    </div>
                  </div>

                  <form onSubmit={handleAddCategory} className="flex flex-col gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Topic Title / Category Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Deposit Pending Problem, UPI Refund Process"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-[#111b21] focus:bg-white focus:outline-none focus:border-[#008069] font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Detailed Explanation / Solution</label>
                      <textarea
                        rows={3}
                        placeholder="Enter the official step-by-step solution text..."
                        value={newCatText}
                        onChange={(e) => setNewCatText(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-[#111b21] focus:bg-white focus:outline-none focus:border-[#008069] font-normal"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={!newCatName.trim() || !newCatText.trim()}
                        className="bg-[#008069] hover:bg-[#006e5a] disabled:opacity-50 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                      >
                        <Plus size={14} />
                        <span>Add FAQ Topic</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* FAQ List */}
                <div className="flex flex-col gap-3">
                  <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider font-mono">
                    Active Knowledge Topics ({categories.length})
                  </h4>

                  {categories.map((cat) => (
                    <div key={cat.categoryId} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col gap-2">
                      {editingCatId === cat.categoryId ? (
                        <div className="flex flex-col gap-3">
                          <input
                            type="text"
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold"
                          />
                          <textarea
                            rows={3}
                            value={editingCatText}
                            onChange={(e) => setEditingCatText(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingCatId(null)}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditCategory(cat.categoryId)}
                              className="px-3 py-1.5 rounded-xl bg-[#008069] text-white text-xs font-bold shadow-xs hover:bg-[#006e5a]"
                            >
                              Save Changes
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between">
                            <h5 className="font-bold text-sm text-[#111b21]">{cat.name}</h5>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(cat.categoryId);
                                  setEditingCatName(cat.name);
                                  setEditingCatText(cat.infoText);
                                }}
                                className="text-xs text-[#008069] hover:bg-emerald-50 px-2 py-1 rounded-lg font-bold transition-colors"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat.categoryId)}
                                className="text-xs text-rose-600 hover:bg-rose-50 p-1 rounded-lg transition-colors"
                                title="Delete FAQ Topic"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{cat.infoText}</p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* TAB 5: SUPPORT REPRESENTATIVES & INDIVIDUAL TONE/STYLE                     */}
            {/* ========================================================================= */}
            {activeTab === "bot" && (
              <div className="flex-1 p-4 sm:p-6 overflow-y-auto max-w-4xl mx-auto w-full flex flex-col gap-6">
                {/* MULTI-AGENT ROTATION POOL WITH PER-AGENT TONE & STYLE */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col gap-5">
                  <div className="border-b border-slate-100 pb-3 flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h3 className="font-bold text-sm sm:text-base text-[#111b21] flex items-center gap-2">
                        <Users size={18} className="text-[#008069]" />
                        <span>Live Support Representatives & Tone/Style</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Manage representative profiles and assign unique tone & style (Sexy & Flirty, Sweet & Friendly, Professional, etc.) to each representative.
                      </p>
                    </div>
                    <span className="text-xs font-bold font-mono px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg">
                      {(botConfig.agents || []).length} / 10 Agents
                    </span>
                  </div>

                  {/* Agent Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {(botConfig.agents || []).map((ag) => {
                      const isEditing = editingAgentId === ag.id;
                      const currentAgentMood = ag.mood || botConfig.mood || "sexy_flirty";
                      const currentMoodOption = AGENT_MOOD_OPTIONS.find(m => m.id === currentAgentMood) || AGENT_MOOD_OPTIONS[0];

                      return (
                        <div 
                          key={ag.id} 
                          className="p-4 bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-2xl flex flex-col justify-between gap-3 transition-all"
                        >
                          {isEditing ? (
                            /* Editing Mode */
                            <div className="flex flex-col gap-2.5">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-700">Edit Agent Profile</span>
                              </div>
                              <input
                                type="text"
                                value={editingAgentName}
                                onChange={(e) => setEditingAgentName(e.target.value)}
                                placeholder="Agent Name"
                                className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs font-bold text-[#111b21]"
                              />
                              <input
                                type="text"
                                value={editingAgentRole}
                                onChange={(e) => setEditingAgentRole(e.target.value)}
                                placeholder="Role / Designation"
                                className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-700"
                              />
                              <input
                                type="url"
                                value={editingAgentAvatar}
                                onChange={(e) => setEditingAgentAvatar(e.target.value)}
                                placeholder="Avatar URL"
                                className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs font-mono text-[11px]"
                              />
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Tone & Style</label>
                                <select
                                  value={editingAgentMood}
                                  onChange={(e) => setEditingAgentMood(e.target.value)}
                                  className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs font-semibold text-slate-800"
                                >
                                  {AGENT_MOOD_OPTIONS.map(m => (
                                    <option key={m.id} value={m.id}>{m.label}</option>
                                  ))}
                                </select>
                              </div>
                              <div className="flex items-center justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingAgentId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditAgent(ag.id)}
                                  className="px-3 py-1.5 rounded-lg bg-[#008069] text-white text-xs font-bold hover:bg-[#006e5a] cursor-pointer"
                                >
                                  Save Changes
                                </button>
                              </div>
                            </div>
                          ) : (
                            /* Standard View Mode */
                            <>
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-12 h-12 rounded-full border-2 border-emerald-500/30 overflow-hidden shrink-0 bg-white shadow-2xs">
                                    <img 
                                      src={ag.avatarUrl} 
                                      alt={ag.name} 
                                      className="w-full h-full object-cover" 
                                      referrerPolicy="no-referrer" 
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <h4 className="font-bold text-xs sm:text-sm text-[#111b21] truncate">{ag.name}</h4>
                                    <p className="text-[11px] text-slate-500 font-medium truncate">{ag.role || "VIP Live Support"}</p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingAgentId(ag.id);
                                      setEditingAgentName(ag.name);
                                      setEditingAgentAvatar(ag.avatarUrl);
                                      setEditingAgentRole(ag.role || "VIP Live Support");
                                      setEditingAgentMood(ag.mood || botConfig.mood || "sexy_flirty");
                                    }}
                                    className="p-1.5 text-slate-500 hover:text-[#008069] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                    title="Edit agent profile"
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAgent(ag.id)}
                                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                    title="Remove from pool"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </div>

                              {/* Per-Agent Tone & Style Selector */}
                              <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] font-bold uppercase text-slate-500 font-mono">Tone:</span>
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${currentMoodOption.badgeClass}`}>
                                    {currentMoodOption.shortLabel}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1">
                                  <label htmlFor={`mood-select-${ag.id}`} className="sr-only">Change Tone & Style</label>
                                  <select
                                    id={`mood-select-${ag.id}`}
                                    value={currentAgentMood}
                                    onChange={(e) => handleUpdateAgentMood(ag.id, e.target.value)}
                                    className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-700 focus:outline-none focus:border-[#008069] cursor-pointer"
                                  >
                                    {AGENT_MOOD_OPTIONS.map(m => (
                                      <option key={m.id} value={m.id}>{m.label}</option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Add Agent Row with Tone & Style Selector */}
                  {(botConfig.agents || []).length < 10 && (
                    <div className="bg-[#f8fafc] border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 mt-2 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-xs sm:text-sm text-[#111b21] flex items-center gap-1.5">
                          <Plus size={15} className="text-[#008069]" />
                          <span>Add New Representative Profile</span>
                        </h4>
                        <span className="text-[10px] font-semibold text-slate-500">Instant AI Persona Binding</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          placeholder="Name (e.g. Neha Sharma)"
                          value={newAgentName}
                          onChange={(e) => setNewAgentName(e.target.value)}
                          className="bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-[#111b21] font-bold focus:outline-none focus:border-[#008069]"
                        />
                        <input
                          type="text"
                          placeholder="Role (e.g. Senior Live Help)"
                          value={newAgentRole}
                          onChange={(e) => setNewAgentRole(e.target.value)}
                          className="bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-700 focus:outline-none focus:border-[#008069]"
                        />
                        <div className="flex items-center gap-1.5">
                          <input
                            type="url"
                            placeholder="Avatar Photo URL (Optional)"
                            value={newAgentAvatar}
                            onChange={(e) => setNewAgentAvatar(e.target.value)}
                            className="flex-1 bg-white border border-slate-200 rounded-xl p-2.5 text-xs font-mono text-[11px] focus:outline-none focus:border-[#008069]"
                          />
                          <input 
                            type="file" 
                            accept="image/*" 
                            ref={agentFileInputRef} 
                            onChange={handleAgentFileChange} 
                            className="hidden" 
                          />
                          <button
                            type="button"
                            onClick={() => agentFileInputRef.current?.click()}
                            disabled={isCompressingAgentAvatar}
                            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs transition-colors cursor-pointer shrink-0"
                            title="Upload Avatar Image"
                          >
                            <ImageIcon size={16} />
                          </button>
                        </div>
                      </div>

                      {/* Tone & Style Selection for New Agent */}
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1.5">
                          Select Tone & Style for this Agent
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {AGENT_MOOD_OPTIONS.map((m) => {
                            const isSelected = newAgentMood === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setNewAgentMood(m.id)}
                                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                                  isSelected 
                                    ? "bg-[#008069]/10 border-[#008069] text-[#008069] shadow-2xs" 
                                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                                }`}
                              >
                                <span className="font-bold text-xs truncate">{m.label}</span>
                                <span className="text-[10px] text-slate-500 line-clamp-2 leading-tight">{m.desc}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-end pt-2 border-t border-slate-200/60">
                        <button
                          type="button"
                          onClick={handleAddAgent}
                          disabled={!newAgentName.trim()}
                          className="bg-[#008069] hover:bg-[#006e5a] disabled:opacity-50 text-white font-bold px-5 py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                        >
                          <Plus size={15} />
                          <span>Add Agent with Selected Tone</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* ========================================================================= */}
      {/* LIGHTBOX MODAL (ZOOM, INSPECT, DOWNLOAD & DELETE PAYMENT SCREENSHOT)       */}
      {/* ========================================================================= */}
      {activeLightboxImage && (
        <div 
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-between p-4 animate-fadeIn"
          onClick={() => setActiveLightboxImage(null)}
        >
          {/* Lightbox Header Bar */}
          <div 
            className="w-full max-w-4xl flex items-center justify-between text-white py-2 px-4 bg-white/10 rounded-2xl backdrop-blur-md shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <ImageIcon size={18} className="text-emerald-400" />
              <span className="font-bold text-xs sm:text-sm">Payment Screenshot Inspection Lightbox</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomLevel(prev => Math.max(0.6, prev - 0.25))}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut size={16} />
              </button>
              <span className="text-xs font-mono font-bold px-1.5">{Math.round(zoomLevel * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoomLevel(prev => Math.min(3, prev + 0.25))}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn size={16} />
              </button>

              <a
                href={activeLightboxImage.url}
                download="payment_slip.jpg"
                target="_blank"
                rel="noreferrer"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center gap-1 text-xs font-bold ml-2 cursor-pointer"
                title="Download original file"
              >
                <Download size={16} />
              </a>

              {activeLightboxImage.msgId && activeLightboxImage.userId && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmTarget({
                      type: "screenshot",
                      userId: activeLightboxImage.userId,
                      messageId: activeLightboxImage.msgId,
                      label: "this screenshot"
                    });
                  }}
                  className="p-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white flex items-center gap-1 text-xs font-bold ml-1 cursor-pointer"
                  title="Delete Screenshot"
                >
                  <Trash2 size={16} />
                  <span className="hidden sm:inline">Delete</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveLightboxImage(null)}
                className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white ml-3 cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Lightbox Center Image Viewport */}
          <div 
            className="flex-1 w-full max-w-4xl flex items-center justify-center p-4 overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <img 
              src={activeLightboxImage.url} 
              alt="Full Payment Proof"
              style={{ transform: `scale(${zoomLevel})`, transition: "transform 0.15s ease-out" }}
              className="max-h-[78vh] max-w-full object-contain rounded-xl shadow-2xl border border-white/10"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="text-[11px] text-slate-400 font-mono text-center pb-2 select-none">
            Click outside or press (X) to exit lightbox. Zoom controls supported.
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CONFIRM DELETE DIALOG MODAL (CONFIRM DELETION OF CHAT, MSG, SCREENSHOT)   */}
      {/* ========================================================================= */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-100">
              <Trash2 size={24} />
            </div>

            <div className="text-center">
              <h3 className="font-bold text-base text-[#111b21]">Confirm Deletion</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Are you sure you want to permanently delete <strong className="text-rose-600">{deleteConfirmTarget.label}</strong>? This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  if (deleteConfirmTarget.type === "chat" && deleteConfirmTarget.userId) {
                    executeDeleteWholeChat(deleteConfirmTarget.userId);
                  } else if (deleteConfirmTarget.type === "message" && deleteConfirmTarget.messageId) {
                    executeDeleteMessage(deleteConfirmTarget.messageId);
                  } else if (deleteConfirmTarget.type === "screenshot" && deleteConfirmTarget.userId && deleteConfirmTarget.messageId) {
                    executeDeleteScreenshot(deleteConfirmTarget.userId, deleteConfirmTarget.messageId);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? <RotateCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
