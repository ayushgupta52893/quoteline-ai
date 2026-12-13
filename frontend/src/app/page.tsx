"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import TopCommandBar from "@/components/TopCommandBar";
import Sidebar from "@/components/Sidebar";
import ChatPane from "@/components/ChatPane";
import StudioPane from "@/components/StudioPane";
import GuidedTourModal from "@/components/GuidedTourModal";
import WatermarkModal from "@/components/WatermarkModal";
import MemoryDrawer from "@/components/MemoryDrawer";
import LearningHubModal from "@/components/LearningHubModal";
import SplashIntro from "@/components/SplashIntro";
import {
  createMemory,
  createThread,
  deleteMemory,
  deleteReferenceDocument,
  deleteThread,
  downloadProposalBinary,
  draftProposal,
  fetchWelcomeTurn,
  getLearningCatalog,
  getThreadDetail,
  learnFromEdits,
  listMemories,
  listReferenceDocuments,
  listThreads,
  researchClient,
  researchIndustryPlaybook,
  saveThreadState,
  sendChatTurn,
  submitFeedbackLearn,
  synthesizeCustomIndustry,
  updateMemory,
  uploadReferenceDocument,
  uploadRfqFile,
} from "@/lib/api";
import { createEmptyHeatmap, createInitialProposal, SampleScenario } from "@/lib/samples";
import {
  ChatMessageItem,
  ClientResearchResult,
  DocumentIdentity,
  HeatmapDimension,
  IndustryMode,
  MemoryRule,
  PlaybookCatalogItem,
  ProposalData,
  ReferenceDocumentItem,
  StudioTab,
  ThreadSummary,
  TokenUsage,
  WorkflowStage,
  WorkspaceBackup,
} from "@/types/proposal";

interface ToastItem {
  id: string;
  type: "info" | "success" | "error";
  text: string;
}

export default function QuoteLineWorkspacePage() {
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"chat" | "studio">("chat");
  const [splitRatio, setSplitRatio] = useState(43);
  const draggingRef = useRef(false);

  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const activeThreadIdRef = useRef<string | null>(null);
  const updateActiveThreadId = useCallback((id: string | null) => {
    activeThreadIdRef.current = id;
    setActiveThreadId(id);
  }, []);
  const isStaleThreadError = useCallback((err: unknown): boolean => {
    const msg = (err instanceof Error ? err.message : String(err || "")).toLowerCase();
    return (
      msg.includes("thread not found") ||
      msg.includes("objectdeletederror") ||
      msg.includes("has been deleted") ||
      msg.includes("row is otherwise not present") ||
      /\b404\b/.test(msg)
    );
  }, []);
  const [industryMode, setIndustryMode] = useState<IndustryMode>("robotics");
  const [customIndustryName, setCustomIndustryName] = useState("");
  const [stage, setStage] = useState<WorkflowStage>("discovery");

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [proposal, setProposal] = useState<ProposalData>(() => createInitialProposal("robotics"));
  const [originalDraft, setOriginalDraft] = useState<ProposalData | null>(null);
  const [clientResearch, setClientResearch] = useState<ClientResearchResult | null>(null);

  const [rfqContext, setRfqContext] = useState("");
  const [uploadedRfqName, setUploadedRfqName] = useState<string | null>(null);

  const [isSending, setIsSending] = useState(false);
  const [isResearching, setIsResearching] = useState(false);
  const [isLearning, setIsLearning] = useState(false);

  const [studioTab, setStudioTab] = useState<StudioTab>("readiness");
  const [isSyncingPreview, setIsSyncingPreview] = useState(false);
  const [recentlyUpdated, setRecentlyUpdated] = useState(false);
  const [memories, setMemories] = useState<MemoryRule[]>([]);
  const [sessionTokens, setSessionTokens] = useState<number>(0);
  const [chatError, setChatError] = useState<string | null>(null);
  const lastFailedActionRef = useRef<(() => Promise<void>) | null>(null);

  const [splashOpen, setSplashOpen] = useState(true);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourMode, setTourMode] = useState<"quick" | "full">("quick");
  const [watermarkOpen, setWatermarkOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [learningHubOpen, setLearningHubOpen] = useState(false);

  const [catalog, setCatalog] = useState<PlaybookCatalogItem[]>([]);
  const [ragDocs, setRagDocs] = useState<ReferenceDocumentItem[]>([]);
  const [researchingSlug, setResearchingSlug] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const flashUpdated = useCallback(() => {
    setRecentlyUpdated(true);
    setTimeout(() => setRecentlyUpdated(false), 3200);
  }, []);

  const detectPreviewIntent = useCallback((text: string): StudioTab | null => {
    const low = text.toLowerCase();
    if (/(preview|open|show|view).*(\.docx|word)/.test(low) || low.includes(".docx")) return "word";
    if (/(preview|open|show|view).*(\.xlsx|excel|spreadsheet|bom)/.test(low) || low.includes(".xlsx")) return "excel";
    if (/(preview|open|show|view).*(\.pptx|powerpoint|ppt|slides|deck)/.test(low) || low.includes(".pptx")) return "ppt";
    if (/(preview|open|show|view).*(\.pdf|pdf|print)/.test(low) || low.includes(".pdf")) return "pdf";
    return null;
  }, []);

  const isProposalPlaceholder = useCallback((p: ProposalData): boolean => {
    return (
      p.word_sections.length === 0 ||
      p.executive_summary.startsWith("Start a conversation, upload an RFQ")
    );
  }, []);

  const pushToast = useCallback((type: ToastItem["type"], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  // Theme sync
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [darkMode]);

  const startLiveWelcome = useCallback(
    async (mode: IndustryMode = "robotics") => {
      setIsSending(true);
      setChatError(null);
      try {
        const turn = await fetchWelcomeTurn({ industry_mode: mode });
        updateActiveThreadId(turn.thread_id);
        setStage(turn.stage);
        setMessages([
          {
            id: `w-${Date.now()}`,
            role: "assistant",
            content: turn.assistant_message,
            stage: turn.stage,
            quick_replies: turn.quick_replies,
            captured_summary: turn.captured_summary,
            missing_summary: turn.missing_summary,
            token_usage: turn.token_usage,
          },
        ]);
        if (turn.token_usage?.total_tokens) {
          setSessionTokens(turn.token_usage.total_tokens);
        }
        lastFailedActionRef.current = null;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to initialize live Gemini welcome greeting.";
        setChatError(msg);
        lastFailedActionRef.current = () => startLiveWelcome(mode);
      } finally {
        setIsSending(false);
      }
    },
    [updateActiveThreadId]
  );

  // First-visit live AI welcome + initial threads & memories load
  // Note: Guided tour opens cleanly after SplashIntro completes so modals never overlap.
  useEffect(() => {
    void startLiveWelcome("robotics");
    void (async () => {
      try {
        const [tList, mList, catRes, docRes] = await Promise.all([
          listThreads(),
          listMemories(),
          getLearningCatalog(),
          listReferenceDocuments(),
        ]);
        setThreads(tList);
        setMemories(mList);
        setCatalog(catRes.catalog || []);
        setRagDocs(docRes.documents || []);
      } catch {
        // Non-fatal on sidebar list
      }
    })();
  }, [startLiveWelcome]);

  // Split pane mouse drag
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      const w = window.innerWidth;
      const offset = sidebarOpen ? 256 : 0;
      const available = Math.max(400, w - offset);
      const pct = ((e.clientX - offset) / available) * 100;
      setSplitRatio(Math.max(30, Math.min(68, pct)));
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [sidebarOpen]);

  const refreshThreads = useCallback(async () => {
    try {
      const list = await listThreads();
      setThreads(list);
    } catch {
      // ignore
    }
  }, []);

  const refreshMemories = useCallback(async () => {
    try {
      const list = await listMemories();
      setMemories(list);
    } catch {
      // ignore
    }
  }, []);

  const triggerClientResearch = useCallback(
    async (
      clientName: string,
      plantLocation = "",
      mode: IndustryMode = industryMode,
      customName = customIndustryName,
      threadId = activeThreadId
    ) => {
      if (!clientName.trim()) return;
      setIsResearching(true);
      try {
        const res = await researchClient({
          client_name: clientName.trim(),
          plant_location: plantLocation,
          industry_mode: mode,
          custom_industry_name: customName,
          thread_id: threadId,
        });
        setClientResearch(res);
        setProposal((prev) => ({
          ...prev,
          identity: { ...prev.identity, client_name: res.client_name },
        }));
        if (res.token_usage?.total_tokens) {
          setSessionTokens((prev) => prev + (res.token_usage?.total_tokens || 0));
        }
        if (res.grounded === false) {
          pushToast("info", `${res.research_mode_label || "AI Knowledge Brief - link billing for live web search"} (${res.client_name}).`);
        } else {
          pushToast("success", `Live Search Grounding completed for ${res.client_name} (${res.sources.length} sources).`);
        }
      } catch (err) {
        pushToast("error", err instanceof Error ? err.message : "Client research failed.");
      } finally {
        setIsResearching(false);
      }
    },
    [activeThreadId, customIndustryName, industryMode, pushToast]
  );

  const handleSelectIndustry = async (mode: IndustryMode, customName = "") => {
    setIndustryMode(mode);
    setCustomIndustryName(customName);
    setProposal((prev) => ({
      ...prev,
      industry_mode: mode,
      custom_industry_name: customName,
      heatmap: prev.word_sections.length === 0 ? createEmptyHeatmap(mode) : prev.heatmap,
    }));
    if (mode === "custom" && customName) {
      pushToast("info", `Synthesizing standards & KPIs for ${customName}...`);
      try {
        await synthesizeCustomIndustry(customName);
        pushToast("success", `Custom domain pack ready for ${customName}.`);
      } catch (err) {
        pushToast("error", err instanceof Error ? err.message : "Could not synthesize custom domain pack.");
      }
    } else {
      pushToast("info", `Switched industry pack to ${mode.replace("_", " ").toUpperCase()}.`);
    }
  };

  const handleNewChat = useCallback(() => {
    updateActiveThreadId(null);
    lastFailedActionRef.current = null;
    setMessages([]);
    setProposal(createInitialProposal(industryMode));
    setOriginalDraft(null);
    setClientResearch(null);
    setRfqContext("");
    setUploadedRfqName(null);
    setStage("discovery");
    setStudioTab("readiness");
    setSessionTokens(0);
    setChatError(null);
    void startLiveWelcome(industryMode);
  }, [industryMode, startLiveWelcome, updateActiveThreadId]);

  const handleSelectThread = async (id: string) => {
    lastFailedActionRef.current = null;
    try {
      const detail = await getThreadDetail(id);
      updateActiveThreadId(id);
      setIndustryMode(detail.thread.industry_mode);
      setCustomIndustryName(detail.thread.custom_industry_name || "");
      setStage(detail.thread.stage);
      const loadedMsgs: ChatMessageItem[] = detail.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        created_at: m.created_at,
        stage: (m.metadata?.stage as WorkflowStage) || undefined,
        quick_replies: (m.metadata?.quick_replies as string[]) || undefined,
        captured_summary: (m.metadata?.captured_summary as string[]) || undefined,
        missing_summary: (m.metadata?.missing_summary as string[]) || undefined,
        requires_confirmation: Boolean(m.metadata?.requires_confirmation),
        token_usage: (m.metadata?.token_usage as TokenUsage) || undefined,
      }));
      setMessages(loadedMsgs);
      const msgTokSum = loadedMsgs.reduce((acc, m) => acc + (m.token_usage?.total_tokens || 0), 0);
      const resTok = detail.client_research?.token_usage?.total_tokens || 0;
      setSessionTokens(msgTokSum + resTok);
      setChatError(null);
      if (detail.proposal) setProposal(detail.proposal);
      else setProposal(createInitialProposal(detail.thread.industry_mode));
      setOriginalDraft(detail.original_draft || detail.proposal || null);
      setClientResearch(detail.client_research || null);
    } catch (err) {
      if (isStaleThreadError(err)) {
        setThreads((prev) => prev.filter((t) => t.id !== id));
        handleNewChat();
        pushToast("info", "That conversation no longer exists on the server; started a fresh thread.");
        return;
      }
      pushToast("error", err instanceof Error ? err.message : "Failed to load thread.");
    }
  };

  const handleSendMessage = async (
    text: string,
    options?: {
      forceDraft?: boolean;
      overrideMode?: IndustryMode;
      overrideProposal?: ProposalData;
      overrideHistory?: ChatMessageItem[];
      overrideRfqContext?: string;
      overrideResearch?: ClientResearchResult | null;
      overrideThreadId?: string | null;
      isStaleRetry?: boolean;
    }
  ): Promise<boolean> => {
    // Sync top industry mode switcher when user selects one of the 4 onboarding paths
    let detectedPathMode: IndustryMode | undefined = options?.overrideMode;
    const normLow = text.trim().toLowerCase();
    if (!detectedPathMode) {
      if (normLow === "tool design") detectedPathMode = "tool_design";
      else if (normLow === "robotics") detectedPathMode = "robotics";
      else if (normLow === "hybrid" || normLow === "hybrid (tool design + robotics)") detectedPathMode = "hybrid";
      else if (normLow === "custom proposal" || normLow === "custom") detectedPathMode = "custom";
    }
    if (detectedPathMode && detectedPathMode !== industryMode) {
      setIndustryMode(detectedPathMode);
    }

    const modeToUse = detectedPathMode ?? industryMode;
    const propToUse = options?.overrideProposal ?? proposal;
    const histToUse = options?.overrideHistory ?? messages;
    const rfqToUse = options?.overrideRfqContext ?? rfqContext;
    const resToUse = options?.overrideResearch !== undefined ? options.overrideResearch : clientResearch;
    const threadToUse = options?.overrideThreadId !== undefined ? options.overrideThreadId : activeThreadIdRef.current;

    setChatError(null);
    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };
    const nextHistory = [...histToUse, userMsg];
    setMessages(nextHistory);
    setIsSending(true);

    // Immediate preview intent detection & auto-tab switching
    const requestedTab = detectPreviewIntent(text);
    const placeholderNow = isProposalPlaceholder(propToUse);
    if (requestedTab) {
      setStudioTab(requestedTab);
      setIsSyncingPreview(true);
    } else if (options?.forceDraft || !placeholderNow) {
      setIsSyncingPreview(true);
    }

    let pendingResearchClient: string | null = null;
    let resolvedThreadId = threadToUse;

    try {
      const shouldForceDraft = Boolean(options?.forceDraft) || (Boolean(requestedTab) && placeholderNow && (histToUse.length > 0 || Boolean(rfqToUse) || text.length > 25));
      const turn = await sendChatTurn({
        thread_id: threadToUse,
        message: text,
        industry_mode: modeToUse,
        custom_industry_name: customIndustryName,
        history: histToUse.map((m) => ({ role: m.role, content: m.content })),
        proposal: propToUse,
        client_research: resToUse,
        force_draft: shouldForceDraft,
        rfq_context: rfqToUse,
      });

      resolvedThreadId = turn.thread_id;
      updateActiveThreadId(turn.thread_id);
      setStage(turn.stage);
      lastFailedActionRef.current = null;

      const assistantMsg: ChatMessageItem = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: turn.assistant_message,
        stage: turn.stage,
        quick_replies: turn.quick_replies,
        captured_summary: turn.captured_summary,
        missing_summary: turn.missing_summary,
        requires_confirmation: turn.requires_confirmation,
        token_usage: turn.token_usage,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (turn.token_usage?.total_tokens) {
        setSessionTokens((prev) => prev + (turn.token_usage?.total_tokens || 0));
      }

      if (turn.proposal_patch) {
        setProposal(turn.proposal_patch);
        if (turn.proposal_patch.custom_industry_name) {
          setCustomIndustryName(turn.proposal_patch.custom_industry_name);
        }
        if (!originalDraft && turn.proposal_patch.word_sections.length > 0) {
          setOriginalDraft(turn.proposal_patch);
        }
        flashUpdated();
      } else {
        setProposal((prev) => ({
          ...prev,
          industry_mode: modeToUse,
          readiness_score: turn.readiness_score || prev.readiness_score,
          heatmap: turn.heatmap_scores.length ? turn.heatmap_scores : prev.heatmap,
        }));
      }

      if (turn.suggested_memory_rule?.rule_text) {
        try {
          await createMemory({
            category: turn.suggested_memory_rule.category,
            scope: turn.suggested_memory_rule.category === "Client-Specific" ? "client" : "industry",
            client_name: turn.suggested_memory_rule.client_name || propToUse.identity.client_name || "",
            industry_mode: modeToUse,
            rule_text: turn.suggested_memory_rule.rule_text,
            source: "chat",
          });
          await refreshMemories();
          pushToast("info", "Learned a new preference rule from conversation.");
        } catch {
          // ignore non-fatal memory save
        }
      }

      if (turn.should_trigger_research && turn.detected_client_name && !resToUse) {
        pendingResearchClient = turn.detected_client_name;
      }

      if (!requestedTab && turn.stage === "format_showcase" && studioTab === "readiness") {
        setStudioTab("word");
      }

      await refreshThreads();
    } catch (err) {
      if (isStaleThreadError(err) && !options?.isStaleRetry) {
        updateActiveThreadId(null);
        lastFailedActionRef.current = null;
        setIsSending(false);
        setIsSyncingPreview(false);
        return handleSendMessage(text, {
          ...options,
          overrideThreadId: null,
          overrideHistory: histToUse,
          isStaleRetry: true,
        });
      }
      const errMsg = err instanceof Error ? err.message : "Failed to get AI response.";
      if (isStaleThreadError(err)) {
        updateActiveThreadId(null);
      }
      setChatError(errMsg);
      setMessages(histToUse);
      lastFailedActionRef.current = async () => {
        await handleSendMessage(text, {
          ...options,
          overrideThreadId: isStaleThreadError(err) ? null : undefined,
          overrideHistory: histToUse,
          isStaleRetry: true,
        });
      };
      pushToast("error", errMsg);
    } finally {
      setIsSending(false);
      setIsSyncingPreview(false);
    }

    // Run client research strictly AFTER /api/chat returns so calls never run simultaneously
    if (pendingResearchClient) {
      await triggerClientResearch(pendingResearchClient, "", modeToUse, customIndustryName, resolvedThreadId);
      return true;
    }
    return false;
  };

  const handleSelectSample = async (sample: SampleScenario) => {
    setIndustryMode(sample.industry_mode);
    setCustomIndustryName("");
    const freshProp = createInitialProposal(sample.industry_mode);
    freshProp.identity.client_name = sample.client_name;
    freshProp.title = sample.title;
    setProposal(freshProp);
    setOriginalDraft(null);
    setClientResearch(null);
    setMessages([]);
    setSessionTokens(0);
    setChatError(null);
    setStage("discovery");

    let tid: string | null = null;
    try {
      const created = await createThread({
        title: sample.title,
        industry_mode: sample.industry_mode,
        client_name: sample.client_name,
      });
      tid = created.id;
      updateActiveThreadId(tid);
      await refreshThreads();
    } catch {
      // proceed without pre-created thread
    }

    // Sequential flow: run /api/chat first, then trigger /api/research-client after chat completes
    const didResearch = await handleSendMessage(sample.prompt, {
      forceDraft: true,
      overrideMode: sample.industry_mode,
      overrideProposal: freshProp,
      overrideHistory: [],
      overrideResearch: null,
      overrideThreadId: tid,
    });
    if (!didResearch) {
      await triggerClientResearch(sample.client_name, sample.plant_location, sample.industry_mode, "", tid);
    }
  };

  const handleUploadRfq = async (file: File) => {
    pushToast("info", `Parsing ${file.name}...`);
    try {
      const parsed = await uploadRfqFile(file);
      setUploadedRfqName(parsed.filename);
      setRfqContext(parsed.extracted_text);
      pushToast("success", `Parsed ${parsed.filename} (${parsed.summary_meta}).`);
      await handleSendMessage(
        `I have uploaded the RFQ document "${parsed.filename}". Please extract all detected specifications, show a Captured vs. Missing Gap Summary, and ask only the top 2-3 missing questions.`,
        { overrideRfqContext: parsed.extracted_text }
      );
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Failed to parse RFQ file.");
    }
  };

  const handleUpdateProposal = (updated: ProposalData) => {
    setProposal(updated);
    if (activeThreadIdRef.current) {
      void saveThreadState(activeThreadIdRef.current, {
        proposal: updated,
        client_name: updated.identity.client_name,
      }).catch(() => {});
    }
  };

  const handleToggleWinTheme = (id: string) => {
    if (!clientResearch) return;
    const updated: ClientResearchResult = {
      ...clientResearch,
      win_themes: clientResearch.win_themes.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)),
    };
    setClientResearch(updated);
    if (activeThreadIdRef.current) {
      void saveThreadState(activeThreadIdRef.current, { client_research: updated }).catch(() => {});
    }
  };

  const handleFinalizeAndTeach = async () => {
    if (!proposal.word_sections.length) {
      pushToast("info", "Draft a proposal before running self-learning.");
      return;
    }
    setIsLearning(true);
    try {
      const baseline = originalDraft || proposal;
      const res = await learnFromEdits({
        thread_id: activeThreadId,
        client_name: proposal.identity.client_name,
        industry_mode: industryMode,
        original_proposal: baseline,
        edited_proposal: proposal,
      });
      setOriginalDraft(proposal);
      await refreshMemories();
      pushToast("success", `Learned ${res.learned_count} reusable rule(s) into Scoped Memory.`);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Self-learning extraction failed.");
    } finally {
      setIsLearning(false);
    }
  };

  const handleExportBackup = () => {
    const backup: WorkspaceBackup = {
      version: "1.0",
      exported_at: new Date().toISOString(),
      thread: {
        id: activeThreadId || `local-${Date.now()}`,
        title: proposal.title,
        industry_mode: industryMode,
        custom_industry_name: customIndustryName,
        client_name: proposal.identity.client_name,
        stage,
        updated_at: new Date().toISOString(),
      },
      messages,
      proposal,
      original_draft: originalDraft,
      client_research: clientResearch,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quoteline-backup-${proposal.identity.proposal_ref || "workspace"}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast("success", "Workspace JSON backup downloaded.");
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceBackup;
      if (!parsed.proposal) throw new Error("Invalid QuoteLine backup JSON.");
      setIndustryMode(parsed.thread?.industry_mode || parsed.proposal.industry_mode || "robotics");
      setCustomIndustryName(parsed.thread?.custom_industry_name || "");
      setStage(parsed.thread?.stage || "confirm_draft");
      setMessages(parsed.messages || []);
      setProposal(parsed.proposal);
      setOriginalDraft(parsed.original_draft || parsed.proposal);
      setClientResearch(parsed.client_research || null);
      pushToast("success", `Restored workspace backup: ${parsed.proposal.title}`);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Could not load JSON backup.");
    }
  };

  const handleSyncAndSwitchTab = async (tab: StudioTab, promptLabel?: string) => {
    setStudioTab(tab);
    if (tab === "readiness") return;
    if (isProposalPlaceholder(proposal) && (messages.length > 0 || rfqContext) && !isSending && !isSyncingPreview) {
      setIsSyncingPreview(true);
      try {
        const turn = await draftProposal({
          thread_id: activeThreadIdRef.current,
          message: promptLabel || `Hydrate and sync live ${tab.toUpperCase()} preview from all gathered RFQ context.`,
          industry_mode: industryMode,
          custom_industry_name: customIndustryName,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
          proposal,
          client_research: clientResearch,
          rfq_context: rfqContext,
        });
        updateActiveThreadId(turn.thread_id);
        setStage(turn.stage);
        if (turn.token_usage?.total_tokens) {
          setSessionTokens((prev) => prev + (turn.token_usage?.total_tokens || 0));
        }
        if (turn.proposal_patch) {
          setProposal(turn.proposal_patch);
          if (!originalDraft && turn.proposal_patch.word_sections.length > 0) {
            setOriginalDraft(turn.proposal_patch);
          }
          flashUpdated();
        }
        await refreshThreads();
      } catch (err) {
        if (isStaleThreadError(err)) {
          updateActiveThreadId(null);
          void refreshThreads();
        }
        const msg = err instanceof Error ? err.message : "Could not sync live preview.";
        setChatError(msg);
        lastFailedActionRef.current = () => handleSyncAndSwitchTab(tab, promptLabel);
        pushToast("error", msg);
      } finally {
        setIsSyncingPreview(false);
      }
    }
  };

  const handleSlashCommand = (raw: string) => {
    const [cmd, ...rest] = raw.trim().split(" ");
    const arg = rest.join(" ").trim();
    if (cmd === "/research") {
      const target = arg || proposal.identity.client_name;
      if (!target) {
        pushToast("info", "Provide a client name, e.g. /research Tata Motors");
        return;
      }
      void triggerClientResearch(target);
    } else if (cmd === "/draft") {
      void handleSendMessage("Generate the complete multi-format proposal draft now.", { forceDraft: true });
    } else if (cmd === "/preview") {
      const targetTab = detectPreviewIntent(`preview ${arg}`) || "word";
      setMobileView("studio");
      void handleSyncAndSwitchTab(targetTab, `Preview ${targetTab.toUpperCase()} document`);
    } else if (cmd === "/audit") {
      void handleSendMessage(
        "Audit the current proposal for all [CLARIFICATION REQUIRED] gaps, safety/standards risks, and missing commercial exclusions."
      );
    } else if (cmd === "/export") {
      setStudioTab("pdf");
      setMobileView("studio");
      pushToast("info", "Opened PDF & Export Hub.");
    } else if (cmd === "/remember") {
      if (arg) {
        void (async () => {
          await createMemory({
            category: "Industry Standard",
            scope: "industry",
            client_name: proposal.identity.client_name,
            industry_mode: industryMode,
            rule_text: arg,
            source: "manual",
          });
          await refreshMemories();
          pushToast("success", "Saved rule to Scoped Memory.");
        })();
      } else {
        setMemoryOpen(true);
      }
    }
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 2xl:mx-auto 2xl:max-w-[1920px] 2xl:shadow-2xl">
      <TopCommandBar
        industryMode={industryMode}
        customIndustryName={customIndustryName}
        onSelectIndustry={(m, c) => void handleSelectIndustry(m, c)}
        identity={proposal.identity}
        readinessScore={proposal.readiness_score}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
        onToggleSidebar={() => {
          if (typeof window !== "undefined" && window.innerWidth < 1024) {
            setMobileSidebarOpen((s) => !s);
          } else {
            setSidebarOpen((s) => !s);
          }
        }}
        onOpenWatermark={() => setWatermarkOpen(true)}
        onOpenReadiness={() => {
          setStudioTab("readiness");
          setMobileView("studio");
        }}
        onOpenLearningHub={() => setLearningHubOpen(true)}
        onReplaySplash={() => setSplashOpen(true)}
        onStartTour={(mode) => {
          setTourMode(mode);
          setTourOpen(true);
        }}
        onExportBackup={handleExportBackup}
        onImportBackup={(f) => void handleImportBackup(f)}
      />

      {/* Sticky Mobile & Tablet View Switcher (< lg) */}
      <div className="sticky top-0 z-20 flex items-center gap-1.5 border-b border-slate-200/80 bg-white/90 px-3 py-1.5 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={() => setMobileView("chat")}
          className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            mobileView === "chat"
              ? "bg-slate-900 text-white shadow-xs dark:bg-blue-600"
              : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800/70 dark:text-slate-300"
          }`}
        >
          Copilot Chat
        </button>
        <button
          type="button"
          onClick={() => setMobileView("studio")}
          className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            mobileView === "studio"
              ? "bg-slate-900 text-white shadow-xs dark:bg-blue-600"
              : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800/70 dark:text-slate-300"
          }`}
        >
          <span>Readiness &amp; Preview</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
              mobileView === "studio"
                ? "bg-white/20 text-white"
                : "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
            }`}
          >
            {proposal.readiness_score}%
          </span>
        </button>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          open={sidebarOpen}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          threads={threads}
          activeThreadId={activeThreadId}
          onNewChat={() => {
            setMobileSidebarOpen(false);
            handleNewChat();
          }}
          onSelectThread={(id) => {
            setMobileSidebarOpen(false);
            void handleSelectThread(id);
          }}
          onRenameThread={async (id, title) => {
            await saveThreadState(id, { title });
            await refreshThreads();
          }}
          onDeleteThread={async (id) => {
            await deleteThread(id);
            if (id === activeThreadId) handleNewChat();
            await refreshThreads();
          }}
          onOpenMemoryDrawer={() => {
            setMobileSidebarOpen(false);
            setMemoryOpen(true);
          }}
          memoryCount={memories.length}
        />

        {/* Responsive Workspace: Tabbed Full-Height on < lg, Side-by-Side Split on lg+ */}
        <main
          style={{ "--split-ratio": `${splitRatio}%` } as React.CSSProperties}
          className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row"
        >
          <div
            className={`${
              mobileView === "chat" ? "flex flex-1 min-h-0" : "hidden"
            } min-w-0 flex-col lg:flex lg:h-full lg:flex-none lg:shrink-0 lg:basis-[var(--split-ratio)] lg:max-w-[540px] xl:max-w-[600px] lg:border-r lg:border-slate-200 dark:lg:border-slate-800`}
          >
            <ChatPane
              messages={messages}
              stage={stage}
              industryMode={industryMode}
              isSending={isSending}
              isResearching={isResearching}
              uploadedRfqName={uploadedRfqName}
              clientResearch={clientResearch}
              sessionTokens={sessionTokens}
              chatError={chatError}
              onRetryError={() => {
                if (lastFailedActionRef.current) {
                  void lastFailedActionRef.current();
                }
              }}
              onDismissError={() => setChatError(null)}
              onSendMessage={(txt, opts) => void handleSendMessage(txt, opts)}
              onSelectSample={(s) => void handleSelectSample(s)}
              onUploadRfq={(f) => void handleUploadRfq(f)}
              onEditAndRerun={(idx, newTxt) => {
                const sliced = messages.slice(0, idx);
                void handleSendMessage(newTxt, { overrideHistory: sliced });
              }}
              onRegenerate={(idx) => {
                const prevUser = [...messages.slice(0, idx)].reverse().find((m) => m.role === "user");
                if (prevUser) {
                  const sliced = messages.slice(0, Math.max(0, idx - 1));
                  void handleSendMessage(prevUser.content, { overrideHistory: sliced });
                }
              }}
              onForkFromMessage={(idx) => {
                updateActiveThreadId(null);
                setMessages(messages.slice(0, idx + 1));
                pushToast("info", "Forked conversation into a new unsaved branch.");
              }}
              onApproveAndPreview={() => {
                setStage("format_showcase");
                setStudioTab("word");
                setMobileView("studio");
                void handleSendMessage("Approve & Preview Word Document (.docx), Excel, PowerPoint, and PDF formats.");
              }}
              onPreviewFormat={(tab, label) => {
                setStudioTab(tab);
                setMobileView("studio");
                void handleSendMessage(label);
              }}
              onEditManually={() => {
                setMobileView("studio");
                void handleSyncAndSwitchTab("word");
              }}
              onToggleWinTheme={handleToggleWinTheme}
              onSlashCommand={handleSlashCommand}
            />
          </div>

          {/* Drag Handle (Desktop lg+ only) */}
          <div
            onMouseDown={() => {
              draggingRef.current = true;
            }}
            className="hidden w-1.5 cursor-col-resize bg-slate-100 transition hover:bg-blue-400 lg:block dark:bg-slate-900 dark:hover:bg-blue-600"
            title="Drag to resize workspace"
          />

          <div
            className={`${
              mobileView === "studio" ? "flex flex-1 min-h-0" : "hidden"
            } min-w-0 flex-col lg:flex lg:h-full lg:flex-1`}
          >
            <StudioPane
              activeTab={studioTab}
              onChangeTab={(tab) => void handleSyncAndSwitchTab(tab)}
              proposal={proposal}
              clientResearch={clientResearch}
              onUpdateProposal={handleUpdateProposal}
              onResolveGap={(dim: HeatmapDimension) => {
                const missingList = dim.missing_fields.join(", ") || "open requirements";
                setMobileView("chat");
                void handleSendMessage(
                  `Let's resolve the gaps under "${dim.label}" (missing: ${missingList}). Ask me 2 focused questions to fill this in.`
                );
              }}
              onToggleWinTheme={handleToggleWinTheme}
              onRunResearch={() => void triggerClientResearch(proposal.identity.client_name)}
              onDownload={async (fmt) => {
                try {
                  await downloadProposalBinary(fmt, proposal, clientResearch);
                  pushToast("success", `Downloaded ${fmt.toUpperCase()} deliverable.`);
                } catch (err) {
                  pushToast("error", err instanceof Error ? err.message : `Failed to export .${fmt}`);
                }
              }}
              onFinalizeAndTeach={handleFinalizeAndTeach}
              onSaveAndTeach={async (sectionName, originalText, editedText) => {
                const slug = customIndustryName
                  ? customIndustryName.toLowerCase().replace(/[^a-z0-9]+/g, "-")
                  : industryMode;
                try {
                  const res = await submitFeedbackLearn({
                    original_text: originalText,
                    edited_text: editedText,
                    industry_slug: slug,
                    section_name: sectionName,
                  });
                  if (res.token_usage?.total_tokens) {
                    setSessionTokens((prev) => prev + (res.token_usage?.total_tokens || 0));
                  }
                  await refreshMemories();
                  pushToast(
                    "success",
                    res.learned_count > 0
                      ? `Saved & learned ${res.learned_count} generalized rule(s) from "${sectionName}".`
                      : `Edit reviewed (${res.skipped_duplicates} duplicate rule(s) skipped).`
                  );
                } catch (err) {
                  pushToast("error", err instanceof Error ? err.message : "Failed to extract feedback rule.");
                }
              }}
              isLearning={isLearning}
              isSyncing={isSyncingPreview}
              recentlyUpdated={recentlyUpdated}
            />
          </div>
        </main>
      </div>

      {/* Startup Glassmorphism Logo Animation */}
      <SplashIntro
        visible={splashOpen}
        onComplete={() => {
          setSplashOpen(false);
          const seen = typeof window !== "undefined" ? localStorage.getItem("quoteline_tour_seen") : "1";
          if (!seen) {
            setTourOpen(true);
          }
        }}
      />

      {/* Modals & Drawers */}
      <GuidedTourModal
        open={tourOpen}
        mode={tourMode}
        onChangeMode={setTourMode}
        onClose={() => {
          setTourOpen(false);
          if (typeof window !== "undefined") localStorage.setItem("quoteline_tour_seen", "1");
        }}
      />

      <WatermarkModal
        open={watermarkOpen}
        identity={proposal.identity}
        onSave={(updatedId: DocumentIdentity) => {
          handleUpdateProposal({ ...proposal, identity: updatedId });
          pushToast("success", "Document identity & watermark updated.");
        }}
        onClose={() => setWatermarkOpen(false)}
      />

      <MemoryDrawer
        open={memoryOpen}
        memories={memories}
        activeClient={proposal.identity.client_name}
        activeIndustry={industryMode}
        onClose={() => setMemoryOpen(false)}
        onCreate={async (payload) => {
          await createMemory(payload);
          await refreshMemories();
          pushToast("success", "Added new scoped memory rule.");
        }}
        onUpdate={async (id, rule_text) => {
          await updateMemory(id, { rule_text });
          await refreshMemories();
        }}
        onDelete={async (id) => {
          await deleteMemory(id);
          await refreshMemories();
        }}
      />

      <LearningHubModal
        open={learningHubOpen}
        onClose={() => setLearningHubOpen(false)}
        catalog={catalog}
        documents={ragDocs}
        memories={memories}
        researchingSlug={researchingSlug}
        uploadingDoc={uploadingDoc}
        onResearchIndustry={async (item) => {
          setResearchingSlug(item.slug);
          try {
            const updated = await researchIndustryPlaybook({
              industry_name: item.name,
              group_entity: item.group_entity,
              segment: item.segment,
            });
            if (updated.token_usage?.total_tokens) {
              setSessionTokens((prev) => prev + (updated.token_usage?.total_tokens || 0));
            }
            const catRes = await getLearningCatalog();
            setCatalog(catRes.catalog || []);
            pushToast(
              "success",
              `Playbook researched for ${item.name} (${updated.standards.length} standards${updated.grounded === false ? ", offline/public fallback" : ""}).`
            );
          } catch (err) {
            pushToast("error", err instanceof Error ? err.message : "Failed to research industry playbook.");
          } finally {
            setResearchingSlug(null);
          }
        }}
        onStartPlaybookProposal={(item) => {
          setLearningHubOpen(false);
          setIndustryMode("custom");
          setCustomIndustryName(item.name);
          const freshProp = createInitialProposal("custom");
          freshProp.custom_industry_name = item.name;
          freshProp.title = `${item.name} Proposal`;
          if (item.heatmap_dimensions?.length) {
            freshProp.heatmap = item.heatmap_dimensions.map((d) => ({
              key: d.key,
              label: d.label,
              score: 0,
              captured_fields: [],
              missing_fields: d.required_fields || [],
            }));
          }
          setProposal(freshProp);
          void handleSendMessage(
            `Start a ${item.group_entity} ${item.name} proposal using the researched playbook (${item.segment}). Ask me the first batch of discovery questions.`,
            { overrideMode: "custom", overrideProposal: freshProp }
          );
        }}
        onUploadDocument={async (payload) => {
          setUploadingDoc(true);
          try {
            const doc = await uploadReferenceDocument(payload);
            const docRes = await listReferenceDocuments();
            setRagDocs(docRes.documents || []);
            pushToast("success", `Indexed "${doc.filename}" (${doc.chunk_count} chunks, ${doc.retrieval_ready}).`);
          } catch (err) {
            pushToast("error", err instanceof Error ? err.message : "Failed to upload reference document.");
          } finally {
            setUploadingDoc(false);
          }
        }}
        onDeleteDocument={async (docId) => {
          await deleteReferenceDocument(docId);
          const docRes = await listReferenceDocuments();
          setRagDocs(docRes.documents || []);
          pushToast("info", "Removed reference document and chunks.");
        }}
        onDeleteMemory={async (memId) => {
          await deleteMemory(memId);
          await refreshMemories();
        }}
      />

      {/* Toast Stack */}
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-lg backdrop-blur ${
              t.type === "error"
                ? "border-rose-300 bg-rose-50/95 text-rose-900 dark:border-rose-800 dark:bg-rose-950/95 dark:text-rose-100"
                : t.type === "success"
                ? "border-emerald-300 bg-emerald-50/95 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/95 dark:text-emerald-100"
                : "border-slate-200 bg-white/95 text-slate-800 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100"
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
