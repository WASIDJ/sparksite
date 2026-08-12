export interface TemplateItem {
  id: "netflix" | "dashboard" | "kanban" | "fileManager" | "youtube" | "store" | "airbnb" | "spotify";
  emoji: string;
  defaultTitle: string;
  defaultPrompt: string;
}

export const PROJECT_TEMPLATES: TemplateItem[] = [
  {
    id: "netflix",
    emoji: "🎬",
    defaultTitle: "Build a Netflix clone",
    defaultPrompt:
      "Build a Netflix-style homepage with a hero banner (use a nice, dark-mode compatible gradient here), movie sections, responsive cards, and a modal for viewing details using mock data and local state. Use dark mode.",
  },
  {
    id: "dashboard",
    emoji: "📦",
    defaultTitle: "Build an admin dashboard",
    defaultPrompt:
      "Create an admin dashboard with a sidebar, stat cards, a chart placeholder, and a basic table with filter and pagination using local state. Use clear visual grouping and balance in your design for a modern, professional look.",
  },
  {
    id: "kanban",
    emoji: "📋",
    defaultTitle: "Build a kanban board",
    defaultPrompt:
      "Build a kanban board with drag-and-drop using react-beautiful-dnd and support for adding and removing tasks with local state. Use consistent spacing, column widths, and hover effects for a polished UI.",
  },
  {
    id: "fileManager",
    emoji: "🗂️",
    defaultTitle: "Build a file manager",
    defaultPrompt:
      "Build a file manager with folder list, file grid, and options to rename or delete items using mock data and local state. Focus on spacing, clear icons, and visual distinction between folders and files.",
  },
  {
    id: "youtube",
    emoji: "📺",
    defaultTitle: "Build a YouTube clone",
    defaultPrompt:
      "Build a YouTube-style homepage with mock video thumbnails, a category sidebar, and a modal preview with title and description using local state. Ensure clean alignment and a well-organized grid layout.",
  },
  {
    id: "store",
    emoji: "🛍️",
    defaultTitle: "Build a store page",
    defaultPrompt:
      "Build a store page with category filters, a product grid, and local cart logic to add and remove items. Focus on clear typography, spacing, and button states for a great e-commerce UI.",
  },
  {
    id: "airbnb",
    emoji: "🏡",
    defaultTitle: "Build an Airbnb clone",
    defaultPrompt:
      "Build an Airbnb-style listings grid with mock data, filter sidebar, and a modal with property details using local state. Use card spacing, soft shadows, and clean layout for a welcoming design.",
  },
  {
    id: "spotify",
    emoji: "🎵",
    defaultTitle: "Build a Spotify clone",
    defaultPrompt:
      "Build a Spotify-style music player with a sidebar for playlists, a main area for song details, and playback controls. Use local state for managing playback and song selection. Prioritize layout balance and intuitive control placement for a smooth user experience. Use dark mode.",
  },
];
