"""Curated skill catalogue: canonical skills, aliases, categories, difficulty.

This is the transparent dictionary that the extractor uses. Aliases are stored
lower-case in the database and are unique, so one alias maps to one skill.
Ambiguous aliases are marked `weak`: they only count when the phrase appears
capitalised in the original text (for example "React", not the verb "react").
"""
from __future__ import annotations

from dataclasses import dataclass, field

# difficulty: 1 = entry friendly, 2 = intermediate, 3 = specialised


@dataclass(frozen=True)
class SkillSpec:
    name: str
    category: str
    difficulty: int = 2
    aliases: tuple[str, ...] = ()
    weak: tuple[str, ...] = field(default_factory=tuple)

    @property
    def all_phrases(self) -> list[str]:
        return [self.name.lower(), *self.aliases, *self.weak]


SKILLS: list[SkillSpec] = [
    # ---------- programming languages ----------
    SkillSpec("Python", "Programming Language", 1, ("py", "python3", "python 3")),
    SkillSpec("Java", "Programming Language", 2, ("java 8", "java 11", "java 17", "core java")),
    SkillSpec("JavaScript", "Programming Language", 1, ("js", "javascript es6", "ecmascript", "vanilla js")),
    SkillSpec("TypeScript", "Programming Language", 2, ("ts", "typescript 5")),
    SkillSpec("C#", "Programming Language", 2, ("csharp", "c sharp", ".net c#")),
    SkillSpec("C++", "Programming Language", 3, ("cpp", "c plus plus")),
    SkillSpec("PHP", "Programming Language", 2, ("php8", "php 8")),
    SkillSpec("Ruby", "Programming Language", 2, ()),
    SkillSpec("Kotlin", "Programming Language", 2, ()),
    SkillSpec("Swift", "Programming Language", 2, ()),
    SkillSpec("Scala", "Programming Language", 3, ()),
    SkillSpec("Go", "Programming Language", 2, ("golang",), ("go",)),
    SkillSpec("Bash", "Programming Language", 1, ("shell scripting", "shell", "bash scripting")),
    SkillSpec("SQL", "Programming Language", 1, ("ansi sql", "sql queries", "t-sql", "pl/sql")),

    # ---------- frontend ----------
    SkillSpec("React", "Frontend", 2, ("reactjs", "react.js", "react js"), ("react",)),
    SkillSpec("Angular", "Frontend", 2, ("angularjs", "angular 2", "angular 17")),
    SkillSpec("Vue.js", "Frontend", 2, ("vue", "vuejs", "vue 3")),
    SkillSpec("Next.js", "Frontend", 2, ("nextjs", "next js")),
    SkillSpec("HTML", "Frontend", 1, ("html5", "html 5")),
    SkillSpec("CSS", "Frontend", 1, ("css3", "css 3")),
    SkillSpec("Tailwind CSS", "Frontend", 1, ("tailwind", "tailwindcss")),
    SkillSpec("Redux", "Frontend", 2, ("redux toolkit", "reduxjs")),
    SkillSpec("jQuery", "Frontend", 1, ()),
    SkillSpec("SASS", "Frontend", 1, ("scss", "sass/scss")),
    SkillSpec("Webpack", "Frontend", 2, ("vite", "rollup")),
    SkillSpec("Web Accessibility", "Frontend", 2, ("a11y", "wcag", "accessibility standards")),
    SkillSpec("React Native", "Mobile", 2, ()),
    SkillSpec("Flutter", "Mobile", 2, ("dart",)),
    SkillSpec("Android", "Mobile", 2, ("android sdk", "jetpack compose")),
    SkillSpec("iOS", "Mobile", 2, ("ios development", "xcode")),

    # ---------- backend ----------
    SkillSpec("Node.js", "Backend", 2, ("nodejs", "node", "node js")),
    SkillSpec("Express.js", "Backend", 1, ("express", "expressjs")),
    SkillSpec("Spring Boot", "Backend", 2, ("springboot", "spring framework", "spring mvc")),
    SkillSpec("Django", "Backend", 2, ("django rest framework", "drf")),
    SkillSpec("Flask", "Backend", 1, ()),
    SkillSpec("FastAPI", "Backend", 2, ("fast api",)),
    SkillSpec("REST API", "Backend", 1, ("rest", "restful", "rest apis", "restful apis", "rest api design")),
    SkillSpec("GraphQL", "Backend", 2, ("apollo graphql", "apollo server")),
    SkillSpec("Microservices", "Backend", 3, ("microservice", "micro services", "microservice architecture")),
    SkillSpec("gRPC", "Backend", 3, ("grpc",)),
    SkillSpec("ASP.NET Core", "Backend", 2, ("asp.net", "dotnet core", ".net core")),
    SkillSpec("Laravel", "Backend", 2, ()),
    SkillSpec("Ruby on Rails", "Backend", 2, ("rails",)),
    SkillSpec("Message Queues", "Backend", 3, ("rabbitmq", "celery", "sqs")),

    # ---------- databases ----------
    SkillSpec("PostgreSQL", "Database", 2, ("postgres", "psql", "postgresql 16")),
    SkillSpec("MySQL", "Database", 1, ("mariadb",)),
    SkillSpec("MongoDB", "Database", 2, ("mongo", "mongoose")),
    SkillSpec("Redis", "Database", 2, ("redis cache",)),
    SkillSpec("SQLite", "Database", 1, ()),
    SkillSpec("Oracle Database", "Database", 3, ("oracle db", "oracle 19c")),
    SkillSpec("SQL Server", "Database", 2, ("mssql", "microsoft sql server")),
    SkillSpec("Cassandra", "Database", 3, ("apache cassandra",)),
    SkillSpec("DynamoDB", "Database", 3, ("dynamo db",)),
    SkillSpec("Elasticsearch", "Database", 3, ("elastic search", "opensearch")),
    SkillSpec("Snowflake", "Data Engineering", 3, ()),
    SkillSpec("BigQuery", "Data Engineering", 3, ("big query",)),

    # ---------- data & analytics ----------
    SkillSpec("Pandas", "Data & Analytics", 1, ("pandas dataframe",)),
    SkillSpec("NumPy", "Data & Analytics", 1, ("numpy arrays",)),
    SkillSpec("Power BI", "Data & Analytics", 1, ("powerbi",)),
    SkillSpec("Tableau", "Data & Analytics", 1, ()),
    SkillSpec("Excel", "Data & Analytics", 1, ("advanced excel", "ms excel", "spreadsheets")),
    SkillSpec("Looker", "Data & Analytics", 2, ("looker studio",)),
    SkillSpec("Data Modeling", "Data & Analytics", 2, ("data models", "dimensional modeling", "star schema")),
    SkillSpec("A/B Testing", "Data & Analytics", 2, ("split testing", "ab testing", "experiment design")),
    SkillSpec("Statistics", "Data & Analytics", 2, ("statistical analysis", "hypothesis testing", "regression analysis")),
    SkillSpec("Data Visualization", "Data & Analytics", 1, ("dashboards", "data viz", "visualisation", "data visualisation", "visualisation")),
    SkillSpec("Data Cleaning", "Data & Analytics", 1, ("data wrangling", "data preparation", "clean data", "cleaning data")),
    SkillSpec("ETL", "Data Engineering", 2, ("elt", "etl pipelines", "etl pipeline")),
    SkillSpec("Apache Spark", "Data Engineering", 3, ("spark", "pyspark")),
    SkillSpec("Apache Kafka", "Data Engineering", 3, ("kafka", "event streaming")),
    SkillSpec("Apache Airflow", "Data Engineering", 3, ("airflow", "dags")),
    SkillSpec("dbt", "Data Engineering", 2, ("data build tool",)),
    SkillSpec("Data Warehousing", "Data Engineering", 3, ("data warehouse", "warehouse modeling")),

    # ---------- AI & ML ----------
    SkillSpec("Artificial Intelligence", "AI & ML", 2, ("ai", "a.i.", "artificial intelligence")),
    SkillSpec("Data Science", "Data & Analytics", 2, ("data science", "data scientist skills")),
    SkillSpec("Machine Learning", "AI & ML", 3, ("ml", "machine-learning", "supervised learning")),
    SkillSpec("Deep Learning", "AI & ML", 3, ("neural networks", "cnn", "rnn")),
    SkillSpec("Natural Language Processing", "AI & ML", 3, ("nlp", "text mining")),
    SkillSpec("Computer Vision", "AI & ML", 3, ("image classification", "opencv")),
    SkillSpec("Scikit-learn", "AI & ML", 2, ("sklearn", "scikit learn")),
    SkillSpec("TensorFlow", "AI & ML", 3, ("tf", "keras")),
    SkillSpec("PyTorch", "AI & ML", 3, ("torch",)),
    SkillSpec("Hugging Face", "AI & ML", 2, ("transformers library", "huggingface")),
    SkillSpec("Large Language Models", "AI & ML", 3, ("llm", "llms", "large language model")),
    SkillSpec("Generative AI", "AI & ML", 2, ("genai", "gen ai", "generative ai models")),
    SkillSpec("Prompt Engineering", "AI & ML", 1, ("prompt design",)),
    SkillSpec("LangChain", "AI & ML", 3, ("lang chain",)),
    SkillSpec("Retrieval Augmented Generation", "AI & ML", 3, ("rag", "retrieval-augmented generation")),
    SkillSpec("MLOps", "AI & ML", 3, ("ml ops", "model deployment")),
    SkillSpec("Feature Engineering", "AI & ML", 2, ("feature selection",)),
    SkillSpec("Model Evaluation", "AI & ML", 2, ("cross validation", "model metrics", "hyperparameter tuning")),

    # ---------- cloud & devops ----------
    SkillSpec("Cloud Computing", "Cloud & DevOps", 2,
              ("cloud technologies", "cloud platforms", "public cloud", "cloud infrastructure")),
    SkillSpec("AWS", "Cloud & DevOps", 2, ("amazon web services", "ec2", "s3", "lambda")),
    SkillSpec("Azure", "Cloud & DevOps", 2, ("microsoft azure", "azure devops")),
    SkillSpec("Google Cloud", "Cloud & DevOps", 2, ("gcp", "google cloud platform")),
    SkillSpec("Docker", "Cloud & DevOps", 2, ("containers", "containerization", "dockerfile")),
    SkillSpec("Kubernetes", "Cloud & DevOps", 3, ("k8s", "eks", "aks")),
    SkillSpec("Terraform", "Cloud & DevOps", 3, ("infrastructure as code", "iac")),
    SkillSpec("Jenkins", "Cloud & DevOps", 2, ()),
    SkillSpec("GitHub Actions", "Cloud & DevOps", 2, ("github workflows",)),
    SkillSpec("CI/CD", "Cloud & DevOps", 2, ("cicd", "continuous integration", "continuous delivery", "ci cd")),
    SkillSpec("Linux", "Cloud & DevOps", 1, ("unix", "ubuntu", "linux server")),
    SkillSpec("Nginx", "Cloud & DevOps", 2, ("reverse proxy",)),
    SkillSpec("Ansible", "Cloud & DevOps", 2, ()),
    SkillSpec("Helm", "Cloud & DevOps", 3, ("helm charts",)),
    SkillSpec("Prometheus", "Cloud & DevOps", 3, ("prometheus monitoring",)),
    SkillSpec("Grafana", "Cloud & DevOps", 2, ("observability dashboards",)),
    SkillSpec("Serverless", "Cloud & DevOps", 2, ("serverless architecture", "aws lambda")),

    # ---------- testing ----------
    SkillSpec("Unit Testing", "Testing", 1, ("unit tests", "junit", "test driven development", "tdd")),
    SkillSpec("Pytest", "Testing", 1, ("pytest fixtures",)),
    SkillSpec("Jest", "Testing", 2, ("jest testing",)),
    SkillSpec("Selenium", "Testing", 2, ()),
    SkillSpec("Cypress", "Testing", 2, ("cypress.io",)),
    SkillSpec("Test Automation", "Testing", 2, ("automated testing", "automation testing")),
    SkillSpec("Postman", "Testing", 1, ("postman collection",)),
    SkillSpec("Load Testing", "Testing", 2, ("jmeter", "k6", "performance testing")),

    # ---------- security ----------
    SkillSpec("OWASP", "Security", 2, ("owasp top 10", "secure coding")),
    SkillSpec("JWT", "Security", 2, ("json web tokens", "json web token")),
    SkillSpec("OAuth", "Security", 2, ("oauth2", "oauth 2.0", "openid connect")),
    SkillSpec("Penetration Testing", "Security", 3, ("pen testing", "ethical hacking")),
    SkillSpec("Encryption", "Security", 2, ("cryptography", "tls")),
    SkillSpec("IAM", "Security", 3, ("identity and access management", "role based access control", "rbac")),

    # ---------- tools & practice ----------
    SkillSpec("Git", "Tools & Practice", 1, ("gitlab", "bitbucket", "version control")),
    SkillSpec("GitHub", "Tools & Practice", 1, ("github pull requests",)),
    SkillSpec("Jira", "Tools & Practice", 1, ("jira boards",)),
    SkillSpec("Agile", "Tools & Practice", 1, ("agile methodology", "agile ceremonies", "kanban")),
    SkillSpec("Scrum", "Tools & Practice", 1, ("scrum master", "sprint planning")),
    SkillSpec("Code Review", "Tools & Practice", 1, ("peer review", "pull request review")),
    SkillSpec("Design Patterns", "Tools & Practice", 2, ("solid principles", "clean architecture")),
    SkillSpec("System Design", "Tools & Practice", 3, ("distributed systems", "scalable architecture")),
    SkillSpec("Data Structures", "Tools & Practice", 2, ("data structure",)),
    SkillSpec("Algorithms", "Tools & Practice", 2, ("algorithm design", "dynamic programming")),
    SkillSpec("Debugging", "Tools & Practice", 1, ("troubleshooting", "root cause analysis")),
    SkillSpec("Technical Documentation", "Tools & Practice", 1, ("documentation", "tech writing")),
    SkillSpec("Stakeholder Communication", "Tools & Practice", 1, ("client communication", "stakeholder comms")),
    SkillSpec("Mentoring", "Tools & Practice", 2, ("coaching", "mentor junior")),
    # ---------- expanded: programming languages ----------
    SkillSpec("Rust", "Programming Language", 3, ("rustlang", "rust language")),
    SkillSpec("Dart", "Programming Language", 2, ("dart language", "flutter dart")),
    SkillSpec("Julia", "Programming Language", 3, ("julia language",)),
    SkillSpec("MATLAB", "Programming Language", 2, ("matlab scripting", "gnu octave")),
    SkillSpec("PowerShell", "Programming Language", 1, ("powershell scripting", "pwsh", "ps1")),
    SkillSpec("Solidity", "Programming Language", 3, ("solidity smart contracts", "smart contracts")),
    SkillSpec("Elixir", "Programming Language", 3, ("elixir language", "phoenix framework")),
    SkillSpec("Haskell", "Programming Language", 3, ("haskell language",)),
    SkillSpec("Lua", "Programming Language", 2, ("lua scripting",)),
    SkillSpec("Perl", "Programming Language", 2, ("perl scripting",)),
    SkillSpec("VBA", "Programming Language", 1, ("visual basic for applications", "excel vba")),
    SkillSpec("Objective-C", "Programming Language", 3, ("objective c", "objc")),
    SkillSpec("Assembly", "Programming Language", 3, ("assembly language", "asm")),
    SkillSpec("C", "Programming Language", 3, ("c language", "c programming"), ("c",)),
    SkillSpec("R Programming", "Programming Language", 2, ("r programming", "r language", "rstudio", "r stats"), ("r",)),
    # ---------- expanded: frontend ----------
    SkillSpec("Svelte", "Frontend", 2, ("sveltekit", "svelte js", "svelte")),
    SkillSpec("SolidJS", "Frontend", 2, ("solid js", "solid-js")),
    SkillSpec("Astro", "Frontend", 2, ("astro framework",)),
    SkillSpec("Nuxt.js", "Frontend", 2, ("nuxt", "nuxtjs")),
    SkillSpec("Gatsby", "Frontend", 2, ("gatsbyjs",)),
    SkillSpec("Storybook", "Frontend", 2, ("storybook components",)),
    SkillSpec("Web Components", "Frontend", 2, ("custom elements", "shadow dom")),
    SkillSpec("Responsive Design", "Frontend", 1, ("responsive web design", "mobile first")),
    SkillSpec("Web Performance", "Frontend", 2, ("core web vitals", "lighthouse")),
    SkillSpec("SEO", "Frontend", 1, ("search engine optimization", "search engine optimisation")),
    SkillSpec("Figma", "Frontend", 1, ("figma design", "figma prototyping")),
    # ---------- expanded: backend ----------
    SkillSpec("NestJS", "Backend", 2, ("nest.js", "nestjs")),
    SkillSpec("Koa", "Backend", 1, ("koa.js",)),
    SkillSpec("Gin", "Backend", 2, ("gin framework", "gin gonic")),
    SkillSpec("Fiber", "Backend", 2, ("gofiber", "fiber framework")),
    SkillSpec("Symfony", "Backend", 2, ("symfony framework",)),
    SkillSpec("CodeIgniter", "Backend", 2, ("code igniter",)),
    SkillSpec(".NET", "Backend", 2, ("dotnet", "dot net", ".net framework")),
    SkillSpec("API Testing", "Testing", 1, ("api testing", "rest api testing")),
    # ---------- expanded: mobile ----------
    SkillSpec("Xamarin", "Mobile", 2, ("xamarin forms",)),
    SkillSpec("Ionic", "Mobile", 2, ("ionic framework",)),
    SkillSpec("Capacitor", "Mobile", 2, ("capacitorjs",)),
    SkillSpec("Kotlin Multiplatform", "Mobile", 3, ("kmp", "kotlin multiplatform mobile")),
    SkillSpec("SwiftUI", "Mobile", 2, ("swift ui", "swiftui")),
    # ---------- expanded: databases / data eng ----------
    SkillSpec("Neo4j", "Database", 3, ("graph database", "neo4j")),
    SkillSpec("Firebase", "Database", 2, ("firestore", "firebase realtime database")),
    SkillSpec("Supabase", "Database", 2, ("supabase backend",)),
    SkillSpec("Redshift", "Data Engineering", 3, ("amazon redshift",)),
    SkillSpec("Databricks", "Data Engineering", 3, ("databricks lakehouse",)),
    SkillSpec("Hadoop", "Data Engineering", 3, ("hadoop ecosystem", "hdfs", "mapreduce")),
    SkillSpec("Hive", "Data Engineering", 3, ("apache hive",)),
    SkillSpec("Flink", "Data Engineering", 3, ("apache flink", "stream processing")),
    SkillSpec("Trino", "Data Engineering", 3, ("presto", "trino query")),
    SkillSpec("ClickHouse", "Data Engineering", 3, ("click house",)),
    SkillSpec("InfluxDB", "Database", 3, ("influx db", "time series database")),
    SkillSpec("TimescaleDB", "Database", 3, ("timescale db",)),
    SkillSpec("CouchDB", "Database", 2, ("couch db",)),
    SkillSpec("Vector Database", "Database", 3, ("vector db", "vector store", "pinecone", "weaviate", "milvus", "qdrant", "chroma")),
    # ---------- expanded: data & analytics ----------
    SkillSpec("Data Analysis", "Data & Analytics", 1, ("data analytics", "analytical skills")),
    SkillSpec("Business Intelligence", "Data & Analytics", 2, ("bi", "bi tools", "business intelligence tools")),
    SkillSpec("Data Governance", "Data & Analytics", 2, ("data stewardship",)),
    SkillSpec("Data Quality", "Data & Analytics", 2, ("data validation", "data quality management")),
    SkillSpec("Experimentation", "Data & Analytics", 2, ("a/b experiments", "experimentation platform")),
    SkillSpec("Forecasting", "Data & Analytics", 2, ("demand forecasting", "predictive analytics")),
    SkillSpec("Time Series", "Data & Analytics", 2, ("time series analysis", "time series forecasting")),
    SkillSpec("Google Sheets", "Data & Analytics", 1, ("gsheets",)),
    SkillSpec("Data Storytelling", "Data & Analytics", 2, ("data communication",)),
    # ---------- expanded: AI & ML ----------
    SkillSpec("AI Agents", "AI & ML", 3, ("agentic ai", "ai agent", "autonomous agents")),
    SkillSpec("Embeddings", "AI & ML", 2, ("text embeddings", "vector embeddings")),
    SkillSpec("Fine-tuning", "AI & ML", 3, ("finetuning", "model fine tuning", "lora", "qlora")),
    SkillSpec("Responsible AI", "AI & ML", 2, ("ai ethics", "responsible ai", "ai governance")),
    SkillSpec("AI Safety", "AI & ML", 3, ("ai alignment", "safety evaluation")),
    SkillSpec("Diffusion Models", "AI & ML", 3, ("stable diffusion", "diffusion model")),
    SkillSpec("Multimodal AI", "AI & ML", 3, ("multimodal models", "vision language models", "vlm")),
    SkillSpec("Reinforcement Learning", "AI & ML", 3, ("reinforcement learning", "q-learning"), ("rl",)),
    SkillSpec("Model Deployment", "AI & ML", 3, ("model serving", "inference", "model serving infrastructure")),
    SkillSpec("Feature Store", "AI & ML", 3, ("feast",)),
    # ---------- expanded: cloud & devops ----------
    SkillSpec("Monitoring", "Cloud & DevOps", 2, ("monitoring", "system monitoring")),
    SkillSpec("Observability", "Cloud & DevOps", 2, ("distributed tracing", "logging", "metrics collection")),
    SkillSpec("Site Reliability Engineering", "Cloud & DevOps", 3, ("sre practices", "site reliability")),
    SkillSpec("Cloud Security", "Cloud & DevOps", 3, ("cloud security posture", "cspm")),
    SkillSpec("Cost Optimization", "Cloud & DevOps", 2, ("cloud cost", "finops")),
    SkillSpec("Load Balancing", "Cloud & DevOps", 2, ("load balancer", "traffic management")),
    SkillSpec("CDN", "Cloud & DevOps", 1, ("content delivery network",)),
    SkillSpec("DNS", "Cloud & DevOps", 1, ("domain name system",)),
    SkillSpec("Networking", "Cloud & DevOps", 2, ("tcp/ip", "networking fundamentals", "vpn", "firewall")),
    SkillSpec("Virtualization", "Cloud & DevOps", 2, ("vmware", "hypervisor", "virtual machines")),
    # ---------- expanded: testing ----------
    SkillSpec("Integration Testing", "Testing", 1, ("integration tests",)),
    SkillSpec("End-to-End Testing", "Testing", 2, ("e2e testing", "end to end tests")),
    SkillSpec("BDD", "Testing", 2, ("behavior driven development", "behave", "cucumber")),
    SkillSpec("Regression Testing", "Testing", 1, ("regression tests",)),
    SkillSpec("Test Planning", "Testing", 1, ("test strategy", "test plan")),
    SkillSpec("QA", "Testing", 1, ("quality assurance", "qa processes")),
    # ---------- expanded: security ----------
    SkillSpec("Security Auditing", "Security", 2, ("security audit", "security review")),
    SkillSpec("Vulnerability Assessment", "Security", 2, ("vulnerability scanning", "vuln assessment", "nessus")),
    SkillSpec("Zero Trust", "Security", 3, ("zero trust architecture",)),
    SkillSpec("SIEM", "Security", 3, ("security information and event management", "splunk", "siem")),
    SkillSpec("Identity Management", "Security", 2, ("identity management", "sso", "single sign on")),
    SkillSpec("Threat Modeling", "Security", 3, ("threat modelling", "threat modeling")),
    SkillSpec("Incident Response", "Security", 2, ("incident response", "incident management")),
    # ---------- expanded: tools & practice / design ----------
    SkillSpec("Confluence", "Tools & Practice", 1, ("confluence wiki", "documentation platform")),
    SkillSpec("UX Design", "Tools & Practice", 2, ("user experience", "ux research", "usability testing")),
    SkillSpec("UI Design", "Tools & Practice", 2, ("user interface design", "ui/ux")),
    SkillSpec("Product Management", "Tools & Practice", 2, ("product management", "product owner", "product strategy")),
    SkillSpec("Project Management", "Tools & Practice", 1, ("project management", "project planning", "pmp")),
    SkillSpec("Technical Leadership", "Tools & Practice", 3, ("tech lead", "technical lead", "engineering leadership")),
    SkillSpec("Code Quality", "Tools & Practice", 2, ("linting", "static analysis", "sonarqube")),
    SkillSpec("Refactoring", "Tools & Practice", 2, ("code refactoring", "legacy modernization")),
    SkillSpec("Performance Optimization", "Tools & Practice", 2, ("performance tuning", "profiling", "performance optimisation")),
    SkillSpec("Cross-functional Collaboration", "Tools & Practice", 1, ("cross functional", "cross-functional teams")),
    # ---------- expanded: soft skills ----------
    SkillSpec("Communication", "Soft Skills", 1, ("communication skills", "verbal communication", "written communication")),
    SkillSpec("Leadership", "Soft Skills", 2, ("leadership skills", "team leadership", "people management")),
    SkillSpec("Teamwork", "Soft Skills", 1, ("team player", "team collaboration", "collaborative")),
    SkillSpec("Problem Solving", "Soft Skills", 1, ("problem-solving", "analytical thinking")),
    SkillSpec("Critical Thinking", "Soft Skills", 2, ("critical thinking", "analytical reasoning")),
    SkillSpec("Adaptability", "Soft Skills", 1, ("adaptability", "flexible", "fast learner")),
    SkillSpec("Time Management", "Soft Skills", 1, ("time management", "prioritization", "deadline management")),
    SkillSpec("Creativity", "Soft Skills", 1, ("creative thinking", "innovation")),
    SkillSpec("Attention to Detail", "Soft Skills", 1, ("attention to detail", "detail oriented")),
    SkillSpec("Collaboration", "Soft Skills", 1, ("collaboration", "collaborative work")),
    SkillSpec("Empathy", "Soft Skills", 2, ("empathy", "user empathy")),
    SkillSpec("Presentation Skills", "Soft Skills", 1, ("presentations", "public speaking")),
    SkillSpec("Negotiation", "Soft Skills", 2, ("negotiation skills", "deal negotiation")),
    SkillSpec("Conflict Resolution", "Soft Skills", 2, ("conflict resolution", "conflict management")),
    SkillSpec("Decision Making", "Soft Skills", 2, ("decision making", "decision-making")),
    SkillSpec("Emotional Intelligence", "Soft Skills", 2, ("eq", "emotional intelligence")),
    # ---------- expanded: business & product ----------
    SkillSpec("Requirements Gathering", "Business & Product", 1, ("requirement analysis", "requirements elicitation")),
    SkillSpec("Stakeholder Management", "Business & Product", 2, ("stakeholder engagement", "stakeholder alignment")),
    SkillSpec("Roadmapping", "Business & Product", 2, ("product roadmap", "roadmap planning")),
    SkillSpec("KPI Tracking", "Business & Product", 1, ("kpi", "metrics tracking", "okrs")),
    SkillSpec("Budgeting", "Business & Product", 2, ("budget management", "financial planning")),
    SkillSpec("Risk Management", "Business & Product", 2, ("risk assessment", "risk mitigation")),
    SkillSpec("Process Improvement", "Business & Product", 2, ("process optimization", "continuous improvement", "lean")),
    SkillSpec("Customer Success", "Business & Product", 2, ("customer success", "client success")),
    SkillSpec("Sales", "Business & Product", 2, ("sales skills", "selling", "business development")),
    SkillSpec("Marketing", "Business & Product", 2, ("marketing skills", "digital marketing", "growth marketing")),
    SkillSpec("Business Analysis", "Business & Product", 2, ("business analyst", "business analysis")),
    # ---------- expanded: domain knowledge ----------
    SkillSpec("Healthcare", "Domain Knowledge", 2, ("healthcare domain", "health tech", "clinical")),
    SkillSpec("Fintech", "Domain Knowledge", 2, ("fintech", "financial technology")),
    SkillSpec("E-commerce", "Domain Knowledge", 2, ("ecommerce", "e-commerce", "online retail")),
    SkillSpec("Logistics", "Domain Knowledge", 2, ("logistics", "supply chain")),
    SkillSpec("Telecommunications", "Domain Knowledge", 2, ("telecom", "telecommunications")),
    SkillSpec("EdTech", "Domain Knowledge", 2, ("edtech", "education technology")),
    SkillSpec("Gaming", "Domain Knowledge", 2, ("game development", "gaming industry")),
    SkillSpec("Automotive", "Domain Knowledge", 2, ("automotive", "connected vehicles")),
    SkillSpec("Manufacturing", "Domain Knowledge", 2, ("manufacturing", "industrial automation")),
    SkillSpec("Retail", "Domain Knowledge", 2, ("retail", "retail tech")),
    SkillSpec("Banking", "Domain Knowledge", 2, ("banking", "banking systems")),
    SkillSpec("Insurance", "Domain Knowledge", 2, ("insurance", "insurtech")),
    SkillSpec("Pharma", "Domain Knowledge", 2, ("pharmaceutical", "pharma")),
    SkillSpec("Real Estate", "Domain Knowledge", 2, ("real estate", "proptech")),
    SkillSpec("Travel", "Domain Knowledge", 2, ("travel tech", "hospitality")),
    SkillSpec("Media", "Domain Knowledge", 2, ("media", "adtech")),
    SkillSpec("Public Sector", "Domain Knowledge", 2, ("public sector", "government")),
    SkillSpec("Energy", "Domain Knowledge", 2, ("energy", "renewable energy", "utilities")),
    # ---------- expanded: emerging technology ----------
    SkillSpec("Blockchain", "Emerging Technology", 3, ("blockchain", "distributed ledger", "web3")),
    SkillSpec("AR/VR", "Emerging Technology", 3, ("augmented reality", "virtual reality", "xr", "mixed reality")),
    SkillSpec("IoT", "Emerging Technology", 3, ("internet of things", "iot", "embedded systems")),
    SkillSpec("Edge Computing", "Emerging Technology", 3, ("edge computing", "edge devices")),
    SkillSpec("Quantum Computing", "Emerging Technology", 3, ("quantum computing", "quantum algorithms")),
    SkillSpec("5G", "Emerging Technology", 2, ("5g", "5g networks")),
    SkillSpec("Metaverse", "Emerging Technology", 3, ("metaverse",)),
]

CATEGORIES: list[str] = sorted({s.category for s in SKILLS})

# Canonical role names and the job-title keywords that map to them.
# Keyword order matters: the first match wins, so put the most specific first.
ROLE_KEYWORDS: dict[str, tuple[str, ...]] = {
    "Java Developer": ("java developer", "java engineer", "java backend"),
    "Python Developer": ("python developer", "python engineer"),
    "Full Stack Developer": ("full stack", "fullstack", "full-stack", "mern", "mean stack"),
    "Frontend Developer": ("frontend", "front end", "front-end", "ui developer", "react developer",
                           "angular developer", "web developer"),
    "Backend Developer": ("backend", "back end", "back-end", "api developer", "node developer", "php developer"),
    "Data Analyst": ("data analyst", "business analyst", "bi analyst", "analytics analyst"),
    "Data Scientist": ("data scientist", "applied scientist"),
    "Machine Learning Engineer": ("machine learning engineer", "ml engineer", "ai engineer", "mlops engineer"),
    "Data Engineer": ("data engineer", "etl developer", "analytics engineer"),
    "DevOps Engineer": ("devops", "sre", "site reliability", "platform engineer", "cloud engineer"),
    "Mobile Developer": ("android developer", "ios developer", "mobile developer", "flutter developer"),
    "QA Engineer": ("qa engineer", "test engineer", "sdet", "quality assurance"),
    "Security Engineer": ("security engineer", "security analyst", "application security"),
}

ROLES: list[str] = list(ROLE_KEYWORDS.keys())


def map_title_to_role(title: str) -> str | None:
    """Map a raw job title to a canonical role name."""
    lowered = title.lower()
    for role, keywords in ROLE_KEYWORDS.items():
        for keyword in keywords:
            if keyword in lowered:
                return role
    if "data" in lowered and "scien" in lowered:
        return "Data Scientist"
    return None
