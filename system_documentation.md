# Nyaya AI: System Documentation & Diagrams

This document contains the technical diagrams for the Nyaya AI (Legal-AI-Advisor) platform, modeled after the current codebase and architecture.

---

### Fig 1. Level 0 Data Flow Diagram (Context Diagram)

```mermaid
graph LR
    U[User: Advocate/Judge/Student]
    S((Nyaya AI System))
    EXT[External Services: Twilio/SendGrid]
    DB[(Local Legal Vault)]

    U -- "Legal Queries / Case Data" --> S
    S -- "AI Legal Advice / Reports" --> U
    S -- "OTP / Notification Requests" --> EXT
    EXT -- "OTP Codes" --> U
    S -- "Vector Search / Retrieval" --> DB
    DB -- "Legal Context" --> S
```

---

### Fig 2. Level 1 Data Flow Diagram (Process Overview)

```mermaid
graph TD
    U[User]
    
    subgraph Processes
        P1[1.0 User Authentication]
        P2[2.0 Legal Research & RAG]
        P3[3.0 Virtual Courtroom]
        P4[4.0 Law Mapping & Bail]
        P5[5.0 Profile Management]
    end

    U -- "Credentials" --> P1
    P1 -- "Auth Status" --> U
    
    U -- "Legal Topic" --> P2
    P2 -- "Statutes & Precedents" --> U
    
    U -- "Case Scenario" --> P3
    P3 -- "AI Argument / Simulation" --> U
    
    U -- "IPC Section" --> P4
    P4 -- "BNS Equivalent" --> U
    
    U -- "Profile Edits" --> P5
    P5 -- "Updated Info" --> U
```

---

### Fig 3. Level 2 Data Flow Diagram (Legal Research & RAG)

```mermaid
graph TD
    U[User]
    Q[Query Processor]
    VE[Vector Engine]
    KV[(Knowledge Vault)]
    LLM[Ollama Llama 3]
    RF[Response Formatter]

    U -- "Input Question" --> Q
    Q -- "Semantic Query" --> VE
    VE -- "Search Index" --> KV
    KV -- "Relevant Chunks" --> VE
    VE -- "Augmented Context" --> LLM
    LLM -- "Generated Answer" --> RF
    RF -- "Structured JSON/Markdown" --> U
```

---

### Fig 4. Level 3 Data Flow Diagram (Virtual Courtroom & AI Sara)

```mermaid
graph TD
    U[User]
    WS[WebSocket Manager]
    SE[Scenario Engine]
    SL[AI Sara Logic]
    AV[Avatar Engine: Wav2Lip/TTS]
    TEMP[Temp Media Store]

    U -- "Join Session" --> WS
    WS -- "Load Context" --> SE
    SE -- "Case Facts" --> SL
    SL -- "Argument Text" --> AV
    AV -- "Audio/Video Stream" --> TEMP
    TEMP -- "Media Data URI" --> WS
    WS -- "Synchronized Payload" --> U
```

---

### Fig 5. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USER ||--o{ OTP : "requests"
    USER ||--o{ SESSION : "starts"
    SESSION ||--|| REPORT : "generates"
    KNOWLEDGE_VAULT ||--o{ KNOWLEDGE_CHUNK : "contains"
    
    USER {
        string email PK
        string password
        string first_name
        string last_name
        string role
        string college
        string registration_no
        string govt_id
        string judicial_id
        boolean verified
        datetime created_at
    }

    OTP {
        string email PK
        string hash
        int expiry
        int attempts
    }

    SESSION {
        int id PK
        string user_email FK
        string type
        string scenario
        datetime started_at
    }

    KNOWLEDGE_CHUNK {
        int id PK
        string content
        string source_file
        vector embedding
    }
```

---

### Fig 6. Sequence Diagram (Legal Query Flow)

```mermaid
sequenceDiagram
    participant U as User (Frontend)
    participant B as Node Auth API
    participant P as Python AI Engine
    participant V as Knowledge Vault
    participant L as LLM (Ollama)

    U->>B: Login/Auth Request
    B-->>U: Auth Token
    U->>P: POST /library_search (Query)
    P->>V: vault.query(Query)
    V-->>P: Top K Legal Chunks
    P->>L: Generate(Context + Query)
    L-->>P: Structured Legal Answer
    P-->>U: JSON Response (Title, Provisions, Cases)
```

---

### Fig 7. Class Diagram (Backend Architecture)

```mermaid
classDiagram
    class UserManager {
        +register(userData)
        +login(email, password)
        +verifyOTP(email, otp)
    }
    
    class KnowledgeVault {
        +metadata: list
        +index: FAISS
        +query(text): string
        +add_pdf(path)
        +reload()
    }
    
    class NeuralRotator {
        +ollama_url: string
        +generate(prompt, use_vault)
    }
    
    class ConnectionManager {
        +active_connections: dict
        +connect(room, websocket)
        +broadcast(room, message)
    }
    
    class OTPManager {
        +store: dict
        +send_and_store(email, phone)
        +verify(email, otp)
    }

    NeuralRotator --> KnowledgeVault : "retrieves context"
    OTPManager ..> UserManager : "supports auth"
    ConnectionManager ..> NeuralRotator : "triggers AI Sara"
```

---

### Fig 8. Flowchart of the System

```mermaid
flowchart TD
    Start([User Entry]) --> Auth{Authenticated?}
    Auth -- No --> Register[Registration / OTP Verify]
    Register --> Auth
    Auth -- Yes --> Dashboard[Select Module]
    
    Dashboard --> M1[Legal Mapper]
    Dashboard --> M2[Bail Assistant]
    Dashboard --> M3[Virtual Courtroom]
    Dashboard --> M4[Legal Library]
    
    M1 --> Input1[Enter IPC Section] --> Out1[BNS Equivalent]
    M2 --> Input2[Enter Case Facts] --> Out2[Bail Draft]
    M3 --> Input3[Start Debate] --> Out3[AI sara Arguments]
    M4 --> Input4[Search Topic] --> Out4[Legal Research Report]
    
    Out1 & Out2 & Out3 & Out4 --> Export([Download PDF/Report])
    Export --> End([End Session])
```

---

### Fig 9. Architecture of the UI (Component Hierarchy)

```mermaid
graph TD
    App[Root Layout] --> Nav[Navbar / Sidebar]
    App --> AuthG[Auth Guard]
    AuthG --> Dash[Dashboard]
    
    Dash --> Modules[Module Switcher]
    
    subgraph Module Components
        Modules --> Mapper[MapperModule.tsx]
        Modules --> Bail[BailModule.tsx]
        Modules --> Trainer[TrainerModule.tsx]
        Modules --> Profile[ProfileModule.tsx]
    end
    
    Mapper --> Card[LibraryCard.tsx]
    Trainer --> Chat[ChatInterface.tsx]
    Chat --> Sara[SaraAvatar.tsx]
```
