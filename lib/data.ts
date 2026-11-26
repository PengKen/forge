export type Agent = {
  id: "product" | "architect" | "engineer" | "reviewer";
  name: string;
  role: string;
  description: string;
  color: string;
  icon: "ClipboardList" | "Blocks" | "Code2" | "ShieldCheck";
};

export type Template = {
  title: string;
  description: string;
  prompt: string;
  icon:
    | "ListTodo"
    | "Contact"
    | "Gamepad2"
    | "WalletCards"
    | "Timer"
    | "PanelTop";
};

export const agents: Agent[] = [
  {
    id: "product",
    name: "小策",
    role: "产品经理",
    description: "理解目标与使用场景，把一句话需求拆成清晰、可执行的功能清单。",
    color: "bg-indigo-100 text-indigo-700",
    icon: "ClipboardList",
  },
  {
    id: "architect",
    name: "构构",
    role: "架构师",
    description: "规划页面、组件和数据流，为实现选择简洁可靠的技术结构。",
    color: "bg-sky-100 text-sky-700",
    icon: "Blocks",
  },
  {
    id: "engineer",
    name: "码力",
    role: "工程师",
    description: "根据方案编写可运行的应用代码，并持续响应后续修改要求。",
    color: "bg-emerald-100 text-emerald-700",
    icon: "Code2",
  },
  {
    id: "reviewer",
    name: "审审",
    role: "测试与审查",
    description: "检查交互、视觉和代码质量，发现问题并推动修正后再交付。",
    color: "bg-amber-100 text-amber-700",
    icon: "ShieldCheck",
  },
];

export const templates: Template[] = [
  {
    title: "待办应用",
    description: "管理每日任务、优先级和完成状态。",
    prompt:
      "创建一个简洁的待办应用，支持添加、编辑、删除和完成任务，并可按状态筛选。",
    icon: "ListTodo",
  },
  {
    title: "个人作品集",
    description: "展示个人简介、项目经历和联系方式。",
    prompt:
      "为一名独立设计师创建响应式个人作品集，包含简介、精选项目、服务和联系表单。",
    icon: "Contact",
  },
  {
    title: "贪吃蛇游戏",
    description: "带分数和重新开始功能的经典小游戏。",
    prompt:
      "创建一个可用键盘控制的贪吃蛇游戏，显示当前分数和最高分，并支持一键重新开始。",
    icon: "Gamepad2",
  },
  {
    title: "记账本",
    description: "记录收支并查看分类汇总。",
    prompt:
      "创建一个个人记账本，可记录收入和支出、选择分类，并展示本月余额与分类汇总。",
    icon: "WalletCards",
  },
  {
    title: "番茄钟",
    description: "专注计时、休息提醒和轮次记录。",
    prompt:
      "创建一个番茄钟应用，支持 25 分钟专注与 5 分钟休息切换、暂停、重置和轮次统计。",
    icon: "Timer",
  },
  {
    title: "产品落地页",
    description: "清晰介绍产品价值并引导访客行动。",
    prompt:
      "为一款 AI 会议纪要工具创建现代、响应式的产品落地页，包含首屏、功能、用户评价和行动按钮。",
    icon: "PanelTop",
  },
];
