import type { LucideIcon } from 'lucide-react';

export function Icon({
  of: Of,
  size,
  label,
  className,
}: {
  of: LucideIcon;
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <Of
      className={'icon' + (className ? ' ' + className : '')}
      size={size ?? 20}
      strokeWidth={2}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  );
}

export {
  AlarmClock,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  Award,
  BookA,
  BookOpen,
  Bot,
  Bug,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  CircleX,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Flame,
  FolderOpen,
  Gauge,
  Hand,
  Hourglass,
  Images,
  ImageUp,
  Inbox,
  KeyRound,
  Layers,
  Library,
  Lightbulb,
  Link,
  ListChecks,
  LoaderCircle,
  Lock,
  Merge,
  MessageCircleQuestion,
  MessageSquareWarning,
  Monitor,
  Moon,
  MoreHorizontal,
  NotebookPen,
  Paperclip,
  PartyPopper,
  Pencil,
  PencilLine,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  Send,
  Settings,
  SkipForward,
  Smile,
  Sparkles,
  SquareTerminal,
  Star,
  StickyNote,
  Sun,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  TriangleAlert,
  Type,
  Upload,
  Users,
  WandSparkles,
  Wrench,
  X,
} from 'lucide-react';
