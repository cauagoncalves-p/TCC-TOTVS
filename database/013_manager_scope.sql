/* =====================================================================
   013_manager_scope.sql  |  Escopo do gestor por departamento
   Banco: TotvsRhInteligenteDb. Idempotente.
   Pré-requisitos: dbo.Users (001) e dbo.Departments (003).
   Regra: perfil rh enxerga a empresa toda; perfil gestor enxerga SOMENTE os departamentos
   listados aqui para ele. Gestor sem nenhum registro NÃO enxerga nada (falha fechada).
   A verificação é feita SEMPRE no backend; o frontend apenas reflete.
   ===================================================================== */
USE TotvsRhInteligenteDb;
GO

IF OBJECT_ID('dbo.UserDepartmentScopes') IS NULL
CREATE TABLE dbo.UserDepartmentScopes (
    Id           INT IDENTITY(1,1) PRIMARY KEY,
    UserId       INT NOT NULL CONSTRAINT FK_UserScopes_User REFERENCES dbo.Users(Id),
    DepartmentId INT NOT NULL CONSTRAINT FK_UserScopes_Dept REFERENCES dbo.Departments(Id),
    CreatedBy    INT NULL CONSTRAINT FK_UserScopes_CreatedBy REFERENCES dbo.Users(Id),
    CreatedAt    DATETIME2 NOT NULL CONSTRAINT DF_UserScopes_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_UserScopes UNIQUE (UserId, DepartmentId)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_UserScopes_Dept' AND object_id = OBJECT_ID('dbo.UserDepartmentScopes'))
CREATE INDEX IX_UserScopes_Dept ON dbo.UserDepartmentScopes (DepartmentId, UserId);
GO

/* Conferência: tabela criada */
SELECT name FROM sys.tables WHERE name = 'UserDepartmentScopes';
GO
