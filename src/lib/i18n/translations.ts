export type Language = "en" | "zh";

export const translations = {
  en: {
    common: {
      brandName: "SparkSite",
      signIn: "Sign In",
      signUp: "Sign Up",
      language: "Language",
      english: "English",
      chinese: "简体中文",
      appearance: "Appearance",
      light: "Light",
      dark: "Dark",
      system: "System",
      upgrade: "Upgrade",
      loading: "Loading...",
    },
    home: {
      heroTitle: "Build something with SparkSite",
      heroSubtitle: "Create apps and websites by chatting with AI",
      inputPlaceholder: "What would you like to build?",
      submitHint: "to submit",
      userProjectsTitle: "{name}'s SparkSites",
      noProjects: "No projects found",
      validationEmpty: "Message cannot be empty",
      validationMax: "Message cannot exceed 1000 characters",
      templates: {
        netflix: {
          title: "Build a Netflix clone",
          prompt:
            "Build a Netflix-style homepage with a hero banner (use a nice, dark-mode compatible gradient here), movie sections, responsive cards, and a modal for viewing details using mock data and local state. Use dark mode.",
        },
        dashboard: {
          title: "Build an admin dashboard",
          prompt:
            "Create an admin dashboard with a sidebar, stat cards, a chart placeholder, and a basic table with filter and pagination using local state. Use clear visual grouping and balance in your design for a modern, professional look.",
        },
        kanban: {
          title: "Build a kanban board",
          prompt:
            "Build a kanban board with drag-and-drop using react-beautiful-dnd and support for adding and removing tasks with local state. Use consistent spacing, column widths, and hover effects for a polished UI.",
        },
        fileManager: {
          title: "Build a file manager",
          prompt:
            "Build a file manager with folder list, file grid, and options to rename or delete items using mock data and local state. Focus on spacing, clear icons, and visual distinction between folders and files.",
        },
        youtube: {
          title: "Build a YouTube clone",
          prompt:
            "Build a YouTube-style homepage with mock video thumbnails, a category sidebar, and a modal preview with title and description using local state. Ensure clean alignment and a well-organized grid layout.",
        },
        store: {
          title: "Build a store page",
          prompt:
            "Build a store page with category filters, a product grid, and local cart logic to add and remove items. Focus on clear typography, spacing, and button states for a great e-commerce UI.",
        },
        airbnb: {
          title: "Build an Airbnb clone",
          prompt:
            "Build an Airbnb-style listings grid with mock data, filter sidebar, and a modal with property details using local state. Use card spacing, soft shadows, and clean layout for a welcoming design.",
        },
        spotify: {
          title: "Build a Spotify clone",
          prompt:
            "Build a Spotify-style music player with a sidebar for playlists, a main area for song details, and playback controls. Use local state for managing playback and song selection. Prioritize layout balance and intuitive control placement for a smooth user experience. Use dark mode.",
        },
      },
    },
    project: {
      goToDashboard: "Go to Dashboard",
      demoTab: "Demo",
      codeTab: "Code",
      preview: "Preview",
      refresh: "Refresh",
      clickToCopy: "Click to copy",
      openNewTab: "Open in a new tab",
      inputPlaceholder: "What would you like to build?",
      validationEmpty: "Message cannot be empty",
      validationMax: "Message cannot be longer than 2000 characters",
      freeCreditsRemaining: "{points} free credits remaining",
      proCreditsRemaining: "{points} credits remaining",
      resetsIn: "Resets in {time}",
      shimmerMessages: [
        "Thinking...",
        "Loading...",
        "Generating...",
        "Analyzing your request...",
        "Building your website...",
        "Crafting components...",
        "Optimizing layout...",
        "Adding final touches...",
        "Almost ready...",
      ],
    },
    pricing: {
      title: "Pricing",
      subtitle: "Choose the plan that fits your needs",
    },
    fileExplorer: {
      selectFile: "Select a file to view its content",
      copyClipboard: "Copy to clipboard",
    },
  },
  zh: {
    common: {
      brandName: "SparkSite",
      signIn: "登录",
      signUp: "注册",
      language: "语言",
      english: "English",
      chinese: "简体中文",
      appearance: "外观",
      light: "浅色",
      dark: "深色",
      system: "跟随系统",
      upgrade: "升级 Pro",
      loading: "加载中...",
    },
    home: {
      heroTitle: "使用 SparkSite 构建你的作品",
      heroSubtitle: "通过与 AI 对话轻松创建应用与网站",
      inputPlaceholder: "你想构建什么应用或网页？",
      submitHint: "发送",
      userProjectsTitle: "{name} 的 SparkSite 项目",
      noProjects: "暂无项目",
      validationEmpty: "消息不能为空",
      validationMax: "消息不能超过 1000 个字符",
      templates: {
        netflix: {
          title: "构建 Netflix 视频网站",
          prompt:
            "构建一个 Netflix 风格的首页，带有 Hero 轮播横幅（使用适配深色模式的高级渐变）、视频分类专区、响应式卡片以及使用模拟数据和本地状态查看详情的弹窗。使用深色模式。",
        },
        dashboard: {
          title: "构建后台管理面板",
          prompt:
            "创建一个包含侧边栏、数据统计卡片、图表占位符以及支持筛选和分页的表格面板。采用清晰的视觉分组与均衡布局，呈现现代专业的风格。",
        },
        kanban: {
          title: "构建看板拖拽组件",
          prompt:
            "构建一个支持拖拽的 Kanban 看板，支持使用本地状态添加和删除任务。统一间距、列宽与悬停效果，打造精致的 UI 操作体验。",
        },
        fileManager: {
          title: "构建文件管理器",
          prompt:
            "构建一个包含文件夹列表、文件网格以及重命名/删除功能的文件管理器。注重间距、清晰图标以及文件夹与文件之间的视觉区分。",
        },
        youtube: {
          title: "构建 YouTube 视频平台",
          prompt:
            "构建一个 YouTube 风格的首页，带有模拟视频缩略图、分类侧边栏以及包含标题和描述的预览弹窗。确保对齐整洁、网格布局清晰。",
        },
        store: {
          title: "构建电商商城页面",
          prompt:
            "构建一个包含商品分类筛选、商品网格以及本地购物车加购/删除逻辑的电商页面。突出清晰的排版、间距与按钮交互效果。",
        },
        airbnb: {
          title: "构建 Airbnb 民宿预订",
          prompt:
            "构建一个 Airbnb 风格的房源网格，带有模拟数据、筛选侧边栏以及包含房源详情的弹窗。使用适当卡片间距、柔和阴影与温馨布局。",
        },
        spotify: {
          title: "构建 Spotify 音乐播放器",
          prompt:
            "构建一个 Spotify 风格的音乐播放器，包含歌单侧边栏、歌曲详情主区域以及播放控制条。使用本地状态管理播放与选歌。使用深色模式。",
        },
      },
    },
    project: {
      goToDashboard: "返回仪表盘",
      demoTab: "演示",
      codeTab: "代码",
      preview: "预览",
      refresh: "刷新",
      clickToCopy: "点击复制链接",
      openNewTab: "在新标签页打开",
      inputPlaceholder: "接下来想添加或修改什么？",
      validationEmpty: "消息不能为空",
      validationMax: "消息不能超过 2000 个字符",
      freeCreditsRemaining: "剩余 {points} 次免费积分",
      proCreditsRemaining: "剩余 {points} 次积分",
      resetsIn: "{time} 后重置",
      shimmerMessages: [
        "思考中...",
        "加载中...",
        "生成中...",
        "正在分析你的需求...",
        "正在构建网站...",
        "正在精心打造组件...",
        "正在优化页面布局...",
        "正在做最后微调...",
        "即将准备就绪...",
      ],
    },
    pricing: {
      title: "价格与方案",
      subtitle: "选择最适合您需求的方案",
    },
    fileExplorer: {
      selectFile: "选择文件以查看代码",
      copyClipboard: "复制到剪贴板",
    },
  },
} as const;

export type TranslationSchema = typeof translations.en;
