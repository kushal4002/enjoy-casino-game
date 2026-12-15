window.casinoQuestions = [
  {
    "category": "Order Status Agent",
    "prompt": "What is the main purpose of the Order Status agent?",
    "options": [
      "Place new orders from the terminal",
      "Check the recorded status of a fictional order",
      "Update an order’s delivery address",
      "Create tracking numbers for shipments"
    ],
    "correct": 1
  },
  {
    "category": "Order Status Agent",
    "prompt": "Where does the agent get its order information?",
    "options": [
      "A live shipping website",
      "A customer database",
      "Local Qwen’s own knowledge",
      "A local JSON file with fictional records"
    ],
    "correct": 3
  },
  {
    "category": "Order Status Agent",
    "prompt": "Which file describes the behavior requested specifically for the Order Status agent?",
    "options": [
      "order-status-requirements.md",
      "requirements-template.md",
      "tasks.md",
      "resources/orders.json"
    ],
    "correct": 0
  },
  {
    "category": "Order Status Agent",
    "prompt": "Which file shows the planned agent flow in a diagram?",
    "options": [
      "proposal.md",
      "approvals/design.md",
      "design.md",
      "validation/evaluation_report.md"
    ],
    "correct": 2,
    "clue": "Think about where the flow itself would be documented and where its approval would be recorded."
  },
  {
    "category": "Order Status Agent",
    "prompt": "Where should a presenter look for the commands to run both demo modes?",
    "options": [
      "AGENTS.md",
      "README.md",
      "tasks.md",
      "resources/agent-config.yaml"
    ],
    "correct": 1
  },
  {
    "category": "Order Status Agent",
    "prompt": "What does the agent do when someone asks, “Where is my order?”",
    "options": [
      "Shows the first order in the file",
      "Says the order was not found",
      "Lists all available orders",
      "Asks the user to enter an order ID"
    ],
    "correct": 3
  },
  {
    "category": "Order Status Agent",
    "prompt": "What should the agent say when a user asks about ORD-9999, which is absent from the demo data?",
    "options": [
      "The order was not found",
      "The order is processing",
      "The order has shipped",
      "The order exists, but delivery information is unavailable"
    ],
    "correct": 0
  },
  {
    "category": "Order Status Agent",
    "prompt": "Slightly tougher. What happens if a user asks about ORD-1001 and ORD-9999 together, then replies with ORD-1001?",
    "options": [
      "The agent immediately looks up both IDs and shows both results.",
      "The agent immediately looks up the first ID because it appears first.",
      "The agent asks which order to check, waits for the reply, then looks up only ORD-1001.",
      "The agent asks which order to check, then looks up both IDs after the reply."
    ],
    "correct": 2
  },
  {
    "category": "Order Status Agent",
    "prompt": "Slightly tougher. How does the demo answer a valid order-status question when local Qwen is unavailable?",
    "options": [
      "It uses a cached answer from an earlier Qwen session.",
      "It calls the same read-only lookup directly and answers in the terminal.",
      "It switches to a cloud model to retrieve the record.",
      "It asks the user to wait for Qwen before checking the order."
    ],
    "correct": 1
  },
  {
    "category": "Order Status Agent",
    "prompt": "Slightly tougher. What evidence shows that local Qwen actually used the lookup tool during evaluation?",
    "options": [
      "The terminal started and accepted a question.",
      "The configuration listed lookup_order as an available tool.",
      "The fallback mode returned the expected order status.",
      "The evaluation captured a Qwen-issued lookup_order call and a matching result from the fictional records."
    ],
    "correct": 3,
    "clue": "Look for evidence that connects a tool call from local Qwen with the record it returned."
  }
];
