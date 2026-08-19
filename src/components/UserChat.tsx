import React, { useState, useEffect, useRef } from "react";
import { 
  collection, 
  doc, 
  setDoc, 
  getDocs,
  onSnapshot, 
  query, 
  orderBy, 
  serverTimestamp,
  increment
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Message, Category, AppConfig, UserProfile } from "../types";
import { 
  Send, 
  Paperclip, 
  RotateCw, 
  Bot, 
  ShieldAlert, 
  Sparkles, 
  LogOut,
  ChevronRight,
  User as UserIcon,
  CheckCheck,
  Search,
  X,
  Volume2,
  VolumeX,
  Image as ImageIcon,
  Smile,
  ExternalLink,
  ShieldCheck,
  ChevronDown,
  Clock,
  Users
} from "lucide-react";

interface UserChatProps {
  userId: string;
  userEmail: string;
  userName?: string;
  userPhone?: string;
  appUserId?: string;
  initialAgentId?: string;
  isWebViewMode?: boolean;
  onLogout: () => void;
  onToggleAdminView?: () => void;
  isAdminUser?: boolean;
}

// Sound synthesizer helper for WhatsApp-like soft notification pop
const playNotificationSound = () => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12); // A5
    
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch (e) {
    // Ignore audio error if blocked by browser/webview policy
  }
};

export default function UserChat({ 
  userId, 
  userEmail, 
  userName,
  userPhone,
  appUserId,
  initialAgentId,
  isWebViewMode,
  onLogout, 
  onToggleAdminView, 
  isAdminUser 
}: UserChatProps) {
  // Sound mute state
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Chat scroll tracking for mouse scrollbar and reading older messages
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [unreadBelowCount, setUnreadBelowCount] = useState(0);
  const isScrolledUpRef = useRef(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Search filter in chat
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Lightbox preview for screenshots
  const [previewImageModal, setPreviewImageModal] = useState<string | null>(null);

  // Configs and categories
  const [categories, setCategories] = useState<Category[]>([]);
  const [botConfig, setBotConfig] = useState<AppConfig>({
    botName: "Priya (Live Support)",
    botAvatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
    mood: "sexy_flirty"
  });

  // Current support representative assigned
  const [currentAgent, setCurrentAgent] = useState<{ id?: string; name: string; avatarUrl: string; mood?: string; role?: string }>({
    name: "Priya (Live Support)",
    avatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
    mood: "sexy_flirty"
  });
  const agentSelectedRef = useRef(false);

  // Connecting state to simulate real human waiting loop
  const [isConnecting, setIsConnecting] = useState(true);
  const [connectingStatus, setConnectingStatus] = useState("एजेंट से कनेक्ट किया जा रहा है...");
  const [waitTime, setWaitTime] = useState("2 min");
  const [queuePosition, setQueuePosition] = useState(3);
  const [searchStep, setSearchStep] = useState(1);

  useEffect(() => {
    // Stage 1: Checking server
    setConnectingStatus("एजेंट से कनेक्ट किया जा रहा है...");
    setWaitTime("2 min");
    setQueuePosition(3);
    setSearchStep(1);

    // Stage 2: Busy helpline, waiting in queue (after 500ms)
    const timer1 = setTimeout(() => {
      setConnectingStatus("हेल्पलाइन सर्वर व्यस्त है, कतार (queue) में प्रतीक्षा करें...");
      setWaitTime("1 min");
      setQueuePosition(2);
      setSearchStep(2);
    }, 500);

    // Stage 3: Connecting to specific agent (after 1200ms)
    const timer2 = setTimeout(() => {
      setConnectingStatus(`सफलतापूर्वक एजेंट ${currentAgent.name} से जोड़ा जा रहा है...`);
      setWaitTime("30 sec");
      setQueuePosition(1);
      setSearchStep(3);
    }, 1200);

    // Stage 4: Activating live chat (after 1800ms)
    const timer3 = setTimeout(() => {
      setConnectingStatus("बस एक क्षण! आपका सुरक्षित चैट रूम सक्रिय किया जा रहा है...");
      setWaitTime("10 sec");
      setQueuePosition(0);
      setSearchStep(4);
    }, 1800);

    // Stage 5: Connected! (after 2400ms)
    const timer4 = setTimeout(() => {
      setIsConnecting(false);
    }, 2400);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(timer4);
    };
  }, [currentAgent.name]);

  // Conversation logs
  const [messages, setMessages] = useState<Message[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  
  // Interactive Inputs
  const [inputText, setInputText] = useState("");
  const [selectedImageBase64, setSelectedImageBase64] = useState<string | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [isBotTyping, setIsBotTyping] = useState(false);
  
  // Trigger Paperclip attachment upload
  const [showAttachmentButton, setShowAttachmentButton] = useState(false);

  // References
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // 1. Listen to User Profile block status and update lastSeen temporal nodes
  useEffect(() => {
    const userDocRef = doc(db, "users", userId);
    
    // Create/Sync user index inside DB when they log in
    setDoc(userDocRef, {
      userId,
      email: userEmail || "",
      appUserId: appUserId || "",
      displayName: userName || "App User",
      phone: userPhone || "",
      isWebView: Boolean(isWebViewMode),
      lastSeen: serverTimestamp()
    }, { merge: true });

    const unsubUser = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        setUserProfile(docSnap.data() as UserProfile);
      }
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, "users/" + userId);
    });

    return () => unsubUser();
  }, [userId, userEmail, userName, userPhone, appUserId, isWebViewMode]);

  // Handle Mobile Virtual Keyboard Viewport Resizing
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;

    const handleViewportResize = () => {
      if (chatContainerRef.current) {
        setTimeout(() => {
          scrollRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);
      }
    };

    window.visualViewport.addEventListener("resize", handleViewportResize);
    window.visualViewport.addEventListener("scroll", handleViewportResize);

    return () => {
      window.visualViewport?.removeEventListener("resize", handleViewportResize);
      window.visualViewport?.removeEventListener("scroll", handleViewportResize);
    };
  }, []);

  // 2. Fetch custom bot settings & categories
  useEffect(() => {
    const fetchConfigs = async () => {
      try {
        // Fetch custom AppConfig (Default Bot Name & Avatar)
        const configDocRef = doc(db, "app_config", "settings");
        const unsubConfig = onSnapshot(configDocRef, (snap) => {
          if (snap.exists()) {
            const data = snap.data() as AppConfig;
            setBotConfig(data);
            
            // Multi-Agent selection: If agents exist in pool, assign appropriately with their tone/style
            if (data.agents && data.agents.length > 0) {
              let chosenAgent = data.agents[0];
              if (initialAgentId) {
                const found = data.agents.find(a => a.id === initialAgentId);
                if (found) chosenAgent = found;
              } else if (userId) {
                // Deterministic hash based on userId so user consistently chats with their assigned executive
                const charSum = userId.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
                const index = charSum % data.agents.length;
                chosenAgent = data.agents[index] || data.agents[0];
              }
              setCurrentAgent({
                id: chosenAgent.id,
                name: chosenAgent.name,
                avatarUrl: chosenAgent.avatarUrl,
                role: chosenAgent.role,
                mood: chosenAgent.mood || data.mood || "sexy_flirty"
              });
            } else {
              setCurrentAgent({
                name: data.botName || "Priya (Live Support)",
                avatarUrl: data.botAvatarUrl || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
                mood: data.mood || "sexy_flirty"
              });
            }
          }
        }, (err) => {
          console.warn("Config subscription notice:", err);
        });

        // Fetch Categories
        const catCol = collection(db, "categories");
        const unsubCat = onSnapshot(catCol, (snap) => {
          const catList: Category[] = [];
          snap.forEach((d) => {
            catList.push({ categoryId: d.id, ...(d.data() as Omit<Category, "categoryId">) });
          });
          setCategories(catList);
          setLoadingConfig(false);
        }, (err) => {
          console.warn("Categories subscription notice:", err);
        });

        return () => {
          unsubConfig();
          unsubCat();
        };
      } catch (err) {
        console.error("Config fetch error:", err);
      }
    };

    fetchConfigs();
  }, []);

  // Track scroll position of chat container for mouse scroll reading
  const handleChatScroll = () => {
    const el = chatContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isUp = distanceFromBottom > 100;
    setIsScrolledUp(isUp);
    isScrolledUpRef.current = isUp;
    if (!isUp) {
      setUnreadBelowCount(0);
    }
  };

  const scrollToBottom = (smooth = true) => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: smooth ? "smooth" : "auto"
      });
      setUnreadBelowCount(0);
      setIsScrolledUp(false);
      isScrolledUpRef.current = false;
    }
  };

  // 3. Sync and fetch current conversation messages in real-time
  useEffect(() => {
    const messagesCol = collection(db, "conversations", userId, "messages");
    const q = query(messagesCol, orderBy("timestamp", "asc"));

    const unsubMessages = onSnapshot(q, (snap) => {
      const list: Message[] = [];
      snap.forEach((doc) => {
        list.push(doc.data() as Message);
      });
      setMessages(list);
      
      // Play soft chime when new bot message arrives
      const lastMsg = list[list.length - 1];
      if (lastMsg && lastMsg.sender === "bot" && soundEnabled) {
        playNotificationSound();
      }

      // Auto-scroll to bottom only if user is not scrolled up reading chat history
      if (!isScrolledUpRef.current) {
        setTimeout(() => {
          scrollToBottom(true);
        }, 100);
      } else {
        setUnreadBelowCount((prev) => prev + 1);
      }
    }, (err) => {
      console.warn("Messages subscription sync notice:", err);
    });

    return () => unsubMessages();
  }, [userId, soundEnabled]);

  // 4. Dynamic attachment button logic: Only visible when payment error, deposit problem, or transaction issue is detected
  useEffect(() => {
    const triggerKeywords = [
      "fail", "failed", "deposit", "payment", "paisa", "rupee", "bank", "screenshot", 
      "transfer", "add issue", "pay", "money", "not add", "not added",
      "credit nahi", "paisa nahi", "unsuccessful", "error", "load", "balance",
      "utr", "upi", "txn", "transaction", "recharge", "cut gaya", "debit",
      "kat gaye", "jama nahi", "pesa", "passbook", "receipt", "deducted", "pending", "slip"
    ];
    
    // Check in currently typed input
    const textHasTrigger = triggerKeywords.some(keyword => inputText.toLowerCase().includes(keyword));

    // Check in recent conversation messages if payment/deposit issues or screenshot were discussed
    const recentMessages = messages.slice(-4);
    const historyHasTrigger = recentMessages.some(m => 
      triggerKeywords.some(keyword => (m.text || "").toLowerCase().includes(keyword))
    );

    if (textHasTrigger || historyHasTrigger || selectedImageBase64) {
      setShowAttachmentButton(true);
    } else {
      setShowAttachmentButton(false);
    }
  }, [inputText, messages, selectedImageBase64]);

  // Conversational API proxy caller
  const handleChatCompletion = async (userMsgText: string, stagedImage: string | null) => {
    setIsBotTyping(true);
    
    const defaultFallbackText = "Arey dear, network signal check karke kripya 1 minute me message repeat karein ya payment screenshot upload karein! 😊";
    const activeFallbackText = defaultFallbackText;

    try {
      const recentHistory = messages.slice(-10).map(m => ({
        sender: m.sender,
        text: m.text
      }));

      const bundledCategoriesName = "All Help & FAQ Topics";
      const bundledCategoriesInfo = categories.map(cat => `[Topic: ${cat.name}] ${cat.infoText}`).join("\n");

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: userMsgText,
          history: recentHistory,
          activeCategoryName: bundledCategoriesName,
          activeCategoryInfo: bundledCategoriesInfo,
          botName: currentAgent.name,
          mood: currentAgent.mood || botConfig.mood || "sexy_flirty"
        })
      });

      const data = await response.json();
      const botReply = data.text || activeFallbackText;

      const msgId = "bot_" + Date.now();
      
      // Update local state immediately for snappy real-time UI
      const botMsgObj: Message = {
        messageId: msgId,
        sender: "bot",
        text: botReply,
        timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 } as any
      };
      setMessages(prev => {
        if (prev.some(m => m.messageId === msgId)) return prev;
        return [...prev, botMsgObj];
      });

      if (soundEnabled) {
        playNotificationSound();
      }

      try {
        const messagesCol = collection(db, "conversations", userId, "messages");
        await setDoc(doc(messagesCol, msgId), {
          messageId: msgId,
          sender: "bot",
          text: botReply,
          timestamp: serverTimestamp()
        });

        const convRef = doc(db, "conversations", userId);
        await setDoc(convRef, {
          userId,
          userEmail,
          lastMessage: botReply.substring(0, 100),
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (storeErr) {
        console.warn("Firestore bot message storage warning:", storeErr);
      }

    } catch (error) {
      console.error("Fail chat callback:", error);
      const msgId = "bot_fail_" + Date.now();
      const failMsg: Message = {
        messageId: msgId,
        sender: "bot",
        text: activeFallbackText,
        timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 } as any
      };
      setMessages(prev => [...prev, failMsg]);

      try {
        const messagesCol = collection(db, "conversations", userId, "messages");
        await setDoc(doc(messagesCol, msgId), {
          messageId: msgId,
          sender: "bot",
          text: activeFallbackText,
          timestamp: serverTimestamp()
        });

        const convRef = doc(db, "conversations", userId);
        await setDoc(convRef, {
          userId,
          userEmail,
          lastMessage: activeFallbackText.substring(0, 100),
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (dbErr) {
        console.warn("Failed to append fallback reply to Firestore:", dbErr);
      }
    } finally {
      setIsBotTyping(false);
    }
  };

  // Helper to downscale and compress base64 image representation client side
  const compressImageBase64 = (base64Str: string, maxW = 800, maxH = 800, quality = 0.7): Promise<string> => {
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
        if (!ctx) {
          resolve(base64Str);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const output = canvas.toDataURL("image/jpeg", quality);
        resolve(output);
      };
      img.onerror = () => {
        resolve(base64Str);
      };
      img.src = base64Str;
    });
  };

  // Convert uploaded image to Base64
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64Raw = reader.result as string;
      const compressed = await compressImageBase64(base64Raw);
      setSelectedImageBase64(compressed);
    };
    reader.readAsDataURL(file);
  };

  // Send message submit trigger
  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && !selectedImageBase64) return;

    const currentText = inputText.trim();
    const currentImg = selectedImageBase64;

    // Reset Inputs synchronously
    setInputText("");
    setSelectedImageBase64(null);

    if (soundEnabled) {
      playNotificationSound();
    }

    try {
      const msgId = "usr_" + Date.now();
      const messagesCol = collection(db, "conversations", userId, "messages");

      const messageData: any = {
        messageId: msgId,
        sender: "user",
        text: currentImg && !currentText ? "Screenshot attachment" : currentText,
        timestamp: serverTimestamp()
      };
      if (currentImg) {
        messageData.mediaUrl = currentImg;
      }

      await setDoc(doc(messagesCol, msgId), messageData);

      const convRef = doc(db, "conversations", userId);
      
      const convUpdate: any = {
        userId,
        userEmail,
        lastMessage: currentText ? currentText.substring(0, 100) : "Screen upload logs",
        updatedAt: serverTimestamp()
      };

      if (currentImg) {
        convUpdate.hasScreenshots = true;
        convUpdate.lastScreenshot = currentImg;
      }

      const textLower = currentText.toLowerCase();
      const isPoliceKeyword = textLower.includes("police") || 
                              textLower.includes("cyber") || 
                              textLower.includes("fir") || 
                              textLower.includes("f.i.r") || 
                              textLower.includes("complain") || 
                              textLower.includes("cyber cell") || 
                              textLower.includes("police station") || 
                              textLower.includes("cybercrime") || 
                              textLower.includes("cyber crime");

      if (isPoliceKeyword) {
        convUpdate.flaggedPolice = true;
        convUpdate.policeMentionsCount = increment(1);
      }

      await setDoc(convRef, convUpdate, { merge: true });

      const promptContext = currentImg 
        ? `${currentText || "I have uploaded the screenshot for verification of Payment Not Add Issue."} [Image Attachment Received]`
        : currentText;

      await handleChatCompletion(promptContext, currentImg);

    } catch (err) {
      console.warn("Firestore message sync notice (using local chat session):", err);
      // Fallback: append message to local state so user can still see and chat
      const localMsg: Message = {
        messageId: "usr_local_" + Date.now(),
        sender: "user",
        text: currentImg && !currentText ? "Screenshot attachment" : currentText,
        mediaUrl: currentImg || undefined,
        timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 } as any
      };
      setMessages(prev => [...prev, localMsg]);

      const promptContext = currentImg 
        ? `${currentText || "I have uploaded the screenshot for verification of Payment Not Add Issue."} [Image Attachment Received]`
        : currentText;
      await handleChatCompletion(promptContext, currentImg);
    }
  };

  // Filter messages if search query is active
  const filteredMessages = searchQuery.trim()
    ? messages.filter(m => m.text.toLowerCase().includes(searchQuery.toLowerCase()))
    : messages;

  // Show Block Screen in clean bright light theme if suspended
  if (userProfile?.blocked) {
    return (
      <div className="min-h-screen bg-[#f0f2f5] flex flex-col items-center justify-center p-6 text-center select-none font-sans" id="user-blocked-container">
        <div className="bg-white border border-rose-200 p-8 rounded-2xl max-w-md shadow-lg flex flex-col items-center gap-5">
          <div className="bg-rose-50 text-rose-600 p-4 rounded-full animate-bounce">
            <ShieldAlert size={40} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#111b21] font-sans uppercase tracking-tight">Account Suspended!</h2>
            <p className="text-sm text-slate-500 mt-2.5 leading-relaxed">
              Aapka account temporary ya permanently suspend kiya gaya hai due to terms violation or suspicious actions.
            </p>
            <p className="text-xs text-rose-700 font-semibold font-mono mt-4 bg-rose-50 px-3 py-2 rounded-lg border border-rose-100">
              Details: Contact support at support@chatbot.com for verification.
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 bg-slate-800 hover:bg-slate-900 text-white font-semibold px-6 py-2.5 rounded-lg transition-all text-xs cursor-pointer"
          >
            Sign Out / Switch Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div 
      className={`fixed inset-0 w-full h-full text-[#111b21] flex flex-col justify-center items-center select-none font-sans overflow-hidden ${
        isWebViewMode 
          ? "bg-[#efeae2] p-0" 
          : "md:relative md:inset-auto md:w-auto md:min-h-screen bg-[#efeae2] md:bg-[#e1e2e5] p-0 md:py-6 md:px-4"
      }`} 
      id="user-chat-wrapper"
    >
      
      {/* Background WhatsApp style green top highlight for beautiful desktop depth */}
      {!isWebViewMode && (
        <div className="bg-[#00a884] h-[130px] w-full absolute top-0 left-0 hidden md:block z-0 shadow-sm"></div>
      )}

      {/* Desktop Top Control Bar (Only visible on tablet & desktop screens when not in pure WebView mode) */}
      {!isWebViewMode && (
        <div className="hidden md:flex items-center justify-between w-full max-w-3xl lg:max-w-4xl mb-2 z-10 text-white px-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center font-bold text-xs">
              💬
            </div>
            <span className="font-bold text-sm tracking-tight text-white drop-shadow-xs">RozPlay AI Helpline • Live Desk</span>
          </div>

          <div className="flex items-center gap-2">
            {/* Sound Mute Toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="p-1.5 bg-black/20 hover:bg-black/30 border border-white/10 text-white rounded-lg transition-all cursor-pointer flex items-center gap-1.5 text-xs"
              title={soundEnabled ? "Sound Enabled (Click to Mute)" : "Sound Muted (Click to Unmute)"}
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} className="text-rose-300" />}
              <span className="hidden sm:inline text-[11px] font-medium">{soundEnabled ? "Sound On" : "Muted"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Responsive Frame Container */}
      <div 
        className={`w-full h-full bg-[#efeae2] flex flex-col overflow-hidden relative z-10 transition-all duration-300 ${
          isWebViewMode
            ? "max-w-full h-[100dvh] rounded-none border-none shadow-none"
            : "md:rounded-2xl md:border md:border-slate-300/80 md:shadow-2xl md:max-w-3xl lg:max-w-4xl md:h-[88vh] md:max-h-[860px]"
        }`}
      >
        
        {/* WhatsApp Header */}
        <header className="bg-[#008069] px-3.5 py-2.5 sm:py-3 border-b border-[#006e5a] flex items-center justify-between shrink-0 shadow-sm text-white select-none z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-300/30 overflow-hidden relative flex items-center justify-center shadow-sm shrink-0">
              {currentAgent.avatarUrl ? (
                <img 
                  src={currentAgent.avatarUrl} 
                  alt="Agent avatar" 
                  className="w-full h-full object-cover" 
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150";
                  }}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <UserIcon size={20} className="text-white" />
              )}
              {/* Green online dot badge */}
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 border-2 border-[#008069] rounded-full"></span>
            </div>
            
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-sm text-white tracking-tight truncate leading-tight">
                {currentAgent.name}
              </span>
              <span className="text-[11px] text-emerald-100 font-medium flex items-center gap-1">
                {isBotTyping ? (
                  <span className="text-emerald-200 font-semibold animate-pulse">typing...</span>
                ) : (
                  <span>online • 24/7 Support</span>
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Search Toggle Button */}
            <button
              type="button"
              onClick={() => {
                setShowSearch(!showSearch);
                if (showSearch) setSearchQuery("");
              }}
              className={`p-2 rounded-full text-white transition-all cursor-pointer flex items-center justify-center ${
                showSearch ? "bg-white/30" : "bg-white/10 hover:bg-white/20 active:scale-95"
              }`}
              title="Search Messages"
            >
              <Search size={16} />
            </button>

            {/* Admin quick toggle tool if user is umashankarbiz29@gmail.com */}
            {isAdminUser && onToggleAdminView && (
              <button 
                type="button"
                onClick={onToggleAdminView}
                className="bg-white/20 hover:bg-white/30 active:scale-95 px-2.5 py-1.5 rounded-full text-white transition-all cursor-pointer flex items-center gap-1.5 text-xs font-bold shadow-xs"
                title="Admin Dashboard"
              >
                <ShieldCheck size={14} className="text-emerald-200" />
                <span>Admin</span>
                <ChevronRight size={14} />
              </button>
            )}

            {/* Logout / Reset Session Button */}
            <button 
              type="button"
              onClick={onLogout}
              className="text-white/80 hover:text-white bg-white/10 hover:bg-white/20 active:scale-95 transition-all p-2 rounded-full shrink-0 cursor-pointer flex items-center justify-center"
              title="New Chat Session"
            >
              <LogOut size={16} />
            </button>
          </div>
        </header>

          {/* Search Bar Dropdown */}
          {showSearch && (
            <div className="bg-[#f0f2f5] p-2 border-b border-slate-200 flex items-center gap-2 animate-fadeIn z-10">
              <Search size={14} className="text-slate-400 ml-1 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages, transactions or words..."
                className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#008069]"
                autoFocus
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="p-1 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {/* WhatsApp Textured Chat Background with Fixed Flex Limits */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#efeae2] relative" id="chat-textured-background">
            
            {isConnecting ? (
              /* Matchmaking overlay */
              <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center p-4 sm:p-6 text-center select-none" id="connecting-overlay">
                <div className="p-5 sm:p-6 bg-white border border-slate-200/60 rounded-2xl w-full max-w-[340px] shadow-lg flex flex-col gap-4 animate-fadeIn">
                  
                  {/* Header spinner */}
                  <div className="flex flex-col items-center gap-2">
                    <div className="relative">
                      <div className="w-16 h-16 rounded-full border-4 border-emerald-100 border-t-[#008069] animate-spin flex items-center justify-center"></div>
                      <UserIcon className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-[#008069]" size={24} />
                    </div>
                    <h3 className="font-extrabold text-base text-[#111b21] tracking-tight mt-1">
                      एजेंट से कनेक्ट किया जा रहा है...
                    </h3>
                    <p className="text-[11px] font-semibold text-[#008069] leading-relaxed bg-[#eafef3] border border-[#c0ebd1] px-3 py-1 rounded-full flex items-center justify-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00a884] animate-ping"></span>
                      <span>Connecting to Live Support Executive</span>
                    </p>
                  </div>

                  {/* Queue status block */}
                  <div className="grid grid-cols-2 gap-2.5 bg-[#f8f9fa] border border-slate-200/50 rounded-xl p-3 text-left">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-[#667781] font-bold uppercase tracking-wider">Wait Time</span>
                      <span className="text-xs font-bold text-amber-600 flex items-center gap-1.5">
                        <Clock size={13} className="text-amber-500 shrink-0" />
                        <span>{waitTime}</span>
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 border-l border-slate-200 pl-3">
                      <span className="text-[10px] text-[#667781] font-bold uppercase tracking-wider">Queue Position</span>
                      <span className="text-xs font-bold text-[#111b21] flex items-center gap-1.5">
                        <Users size={13} className="text-[#008069] shrink-0" />
                        <span>{queuePosition > 0 ? `No. ${queuePosition}` : "Connecting..."}</span>
                      </span>
                    </div>
                  </div>

                  {/* Step Indicators */}
                  <div className="flex flex-col gap-2.5 text-left text-xs text-[#54656f] border-t border-slate-100 pt-3.5">
                    <div className="flex items-center gap-2">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${searchStep > 1 ? "bg-[#00a884] text-white" : "bg-emerald-50 border border-emerald-200 text-[#008069]"}`}>
                        {searchStep > 1 ? "✓" : "1"}
                      </span>
                      <span className={`font-semibold ${searchStep === 1 ? "text-[#111b21] font-bold animate-pulse" : "text-[#667781]"}`}>
                        Server connection secured
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${searchStep > 2 ? "bg-[#00a884] text-white" : searchStep === 2 ? "bg-amber-50 border border-amber-300 text-amber-700 font-extrabold animate-pulse" : "bg-slate-100 text-slate-400"}`}>
                        {searchStep > 2 ? "✓" : "2"}
                      </span>
                      <span className={`font-semibold ${searchStep === 2 ? "text-[#111b21] font-bold animate-pulse" : "text-[#667781]"}`}>
                        Checking for online helpline desk
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${searchStep > 3 ? "bg-[#00a884] text-white" : searchStep === 3 ? "bg-indigo-50 border border-indigo-300 text-indigo-700 font-extrabold animate-pulse" : "bg-slate-100 text-slate-400"}`}>
                        {searchStep > 3 ? "✓" : "3"}
                      </span>
                      <span className={`font-semibold ${searchStep === 3 ? "text-[#111b21] font-bold animate-pulse" : "text-[#667781]"}`}>
                        Routing query to {currentAgent.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${searchStep > 4 ? "bg-emerald-50 border border-emerald-300 text-emerald-700 font-extrabold animate-pulse" : "bg-slate-100 text-slate-400"}`}>
                        {searchStep > 4 ? "✓" : "4"}
                      </span>
                      <span className={`font-semibold ${searchStep === 4 ? "text-[#111b21] font-bold animate-pulse" : "text-[#667781]"}`}>
                        Activating personal private workspace
                      </span>
                    </div>
                  </div>

                  {/* Simulated live status update */}
                  <div className="text-[11px] text-[#667781] leading-relaxed bg-[#f0f2f5] px-3.5 py-2 rounded-lg italic font-medium">
                    "{connectingStatus}"
                  </div>

                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
                <div 
                  ref={chatContainerRef}
                  onScroll={handleChatScroll}
                  className="flex-1 min-h-0 overflow-y-auto custom-chat-scrollbar px-3 sm:px-5 py-3 flex flex-col gap-3 overscroll-contain relative"
                >
                  
                  {/* Security Notice */}
                  <div className="bg-[#ffeecd] border border-[#e1dfda] p-2 rounded-xl flex items-start gap-2 max-w-[95%] mx-auto mb-0.5 shrink-0 text-center shadow-xs">
                    <ShieldAlert className="text-[#667781] shrink-0 mt-0.5" size={13} />
                    <p className="text-[11px] text-[#54656f] leading-tight select-none">
                      Messages and calls are end-to-end encrypted. Official 24/7 Live Support assistance.
                    </p>
                  </div>

                    {/* Greeting from support executive */}
                    <div className="bg-white border border-[#e9edef] text-[#111b21] p-3.5 rounded-2xl text-[14px] sm:text-[15px] leading-relaxed max-w-[88%] sm:max-w-[75%] self-start rounded-tl-xs shadow-xs relative">
                      <p className="whitespace-pre-line text-[#111b21]" id="default-greeting-text">
                        Namaste dear! Main {currentAgent.name} hoon. 💐
                        {"\n\n"}
                        Aapko wallet balance add karne, withdrawal approval ya tasks me jo bhi issue hai, kripya batayein!
                      </p>
                    </div>

                    {/* Render Conversational Chat list */}
                    {filteredMessages.map((msg) => {
                      const isUsr = msg.sender === "user";
                      return (
                        <div
                          key={msg.messageId}
                          className={`flex flex-col max-w-[86%] sm:max-w-[75%] animate-fadeIn ${
                            isUsr ? "self-end items-end" : "self-start items-start"
                          }`}
                        >
                          <div
                            className={`px-3.5 py-2.5 rounded-2xl text-[14px] sm:text-[15px] leading-relaxed relative shadow-xs border ${
                              isUsr
                                ? "bg-[#d9fdd3] border-[#c0ebd1] text-[#111b21] rounded-tr-xs"
                                : "bg-white border-[#e9edef] text-[#111b21] rounded-tl-xs"
                            }`}
                          >
                            {/* Embedded image thumbnail with click-to-zoom */}
                            {msg.mediaUrl && (
                              <div 
                                onClick={() => setPreviewImageModal(msg.mediaUrl || null)}
                                className="mb-2 rounded-xl overflow-hidden bg-slate-50 border border-slate-200 cursor-pointer group relative"
                              >
                                <img 
                                  src={msg.mediaUrl} 
                                  alt="Screenshot" 
                                  className="w-full h-auto object-cover max-h-[240px] group-hover:scale-105 transition-transform" 
                                  referrerPolicy="no-referrer"
                                />
                                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-semibold gap-1">
                                  <ExternalLink size={14} />
                                  <span>Tap to View Full Screen</span>
                                </div>
                              </div>
                            )}
                            <p className="whitespace-pre-line break-words">{msg.text}</p>
                          </div>
                          
                          {/* Micro timestamps with checkmarks */}
                          <div className="flex items-center gap-1 mt-0.5 px-1">
                            <span className="text-[9px] text-[#667781] select-none font-mono">
                              {new Date(msg.timestamp?.seconds ? msg.timestamp.seconds * 1000 : Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {isUsr && <CheckCheck size={13} className="text-[#53bdeb]" />}
                          </div>
                        </div>
                      );
                    })}

                    {/* Pulsing agent typing placeholder */}
                    {isBotTyping && (
                      <div className="self-start flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white border border-[#e9edef] text-xs text-[#008069] rounded-tl-xs shadow-xs animate-pulse">
                        <div className="flex gap-1 items-center">
                          <span className="w-1.5 h-1.5 bg-[#008069] rounded-full animate-bounce"></span>
                          <span className="w-1.5 h-1.5 bg-[#008069] rounded-full animate-bounce [animation-delay:0.2s]"></span>
                          <span className="w-1.5 h-1.5 bg-[#008069] rounded-full animate-bounce [animation-delay:0.4s]"></span>
                        </div>
                        <span className="font-semibold text-[11px]">{currentAgent.name} typing...</span>
                      </div>
                    )}

                    {/* Scroll Target */}
                    <div ref={scrollRef} />
                  </div>

                {/* Floating "Scroll to Bottom / Jump to Latest" Button for reading past chats with mouse */}
                {isScrolledUp && !isConnecting && (
                  <button
                    type="button"
                    onClick={() => scrollToBottom(true)}
                    className="absolute right-4 sm:right-6 bottom-16 sm:bottom-18 bg-white/95 hover:bg-white text-slate-700 hover:text-[#008069] border border-slate-300 shadow-xl rounded-full px-3 py-2 flex items-center gap-1.5 transition-all z-30 cursor-pointer animate-fadeIn hover:scale-105 active:scale-95 group backdrop-blur-xs"
                    title="Jump to latest message (माउस से नवीनतम मैसेज पर जाएं)"
                  >
                    <ChevronDown size={18} className="text-[#008069] group-hover:translate-y-0.5 transition-transform" />
                    <span className="text-xs font-bold text-slate-700">Latest</span>
                    {unreadBelowCount > 0 && (
                      <span className="bg-[#00a884] text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full animate-pulse shadow-xs">
                        {unreadBelowCount} new
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Screenshot media preview floating overlay staging */}
            {selectedImageBase64 && (
              <div className="mx-2.5 my-1 bg-white border border-emerald-200 p-2 rounded-xl flex items-center justify-between shadow-md animate-fadeIn shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 shrink-0">
                    <img src={selectedImageBase64} alt="Staged upload" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#008069] font-mono">Screenshot Ready</span>
                    <p className="text-[11px] text-slate-500 truncate max-w-[180px]">Ready to send receipt...</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedImageBase64(null)}
                  className="bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold px-2.5 py-1 rounded-lg text-[11px] transition-colors cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}

            {/* Interactive User Input Control box */}
            <form 
              onSubmit={handleSend}
              className="bg-[#f0f2f5] px-2.5 py-2 sm:py-2.5 border-t border-slate-200/80 flex items-center gap-2 select-none shrink-0"
            >
              <input
                type="file"
                accept="image/*"
                ref={fileInputRef}
                className="hidden"
                onChange={handleImageChange}
              />

              {/* Attachment Clip - Only visible when payment error or deposit problem is detected */}
              {(showAttachmentButton || selectedImageBase64) && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 rounded-full transition-all border flex items-center justify-center shrink-0 cursor-pointer active:scale-95 bg-[#eafef3] border-[#00a884] text-[#008069] animate-fadeIn shadow-xs"
                  title="Attach Payment Screenshot"
                >
                  <Paperclip size={18} />
                </button>
              )}

              {/* Text Input */}
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onFocus={() => {
                  setTimeout(() => {
                    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
                  }, 200);
                }}
                placeholder="Type a message (संदेश लिखें)..."
                className="flex-1 bg-white border border-slate-200 rounded-full px-4 py-2 text-[15px] sm:text-sm text-[#111b21] placeholder-[#667781] focus:outline-none focus:border-[#008069] focus:ring-1 focus:ring-[#008069] shadow-xs"
              />

              {/* Send Button */}
              <button
                type="submit"
                disabled={!inputText.trim() && !selectedImageBase64}
                className="w-10 h-10 bg-[#00a884] hover:bg-[#008f70] disabled:bg-slate-300 text-white rounded-full transition-all shadow-md active:scale-95 cursor-pointer shrink-0 flex items-center justify-center"
                title="Send Message"
              >
                <Send size={16} />
              </button>
            </form>

          </div>
        </div>

      {/* ================= LIGHTBOX IMAGE MODAL ================= */}
      {previewImageModal && (
        <div 
          className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn"
          onClick={() => setPreviewImageModal(null)}
        >
          <div className="relative max-w-2xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="p-3 bg-slate-900 text-white flex items-center justify-between">
              <span className="text-xs font-bold tracking-wide">Screenshot Viewer</span>
              <button
                type="button"
                onClick={() => setPreviewImageModal(null)}
                className="p-1 rounded-full hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img 
                src={previewImageModal} 
                alt="Enlarged Screenshot" 
                className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-lg"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
