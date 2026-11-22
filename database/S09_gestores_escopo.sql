/* =====================================================================
   S09_gestores_escopo.sql  |  Gestores de teste com escopo por departamento
   Pré-requisitos: S01 aplicado e script 013.
     gestor.seed@seed.exemplo.com ....... só TECNOLOGIA (o "T.I")
     gestor2.seed@seed.exemplo.com ...... só ATENDIMENTO
     gestor3.seed@seed.exemplo.com ...... COMERCIAL e LOGÍSTICA (dois departamentos)
     gestor.semdepto@seed.exemplo.com ... gestor SEM departamento (não deve ver nada)
   Todos usam a mesma senha de desenvolvimento dos demais usuários do seed.
   ===================================================================== */
USE TotvsRhInteligenteDb;
GO
SET NOCOUNT ON;
SET NOEXEC OFF;
GO

IF OBJECT_ID('dbo.SeedConfig') IS NULL OR OBJECT_ID('dbo.UserDepartmentScopes') IS NULL
   OR NOT EXISTS (SELECT 1 FROM dbo.Users WHERE Email = N'gestor.seed@seed.exemplo.com')
BEGIN
    RAISERROR(N'Pré-requisitos ausentes: rode o S01 e aplique o script 013.', 16, 1);
    SET NOEXEC ON;
END
GO

SET XACT_ABORT ON;
BEGIN TRY
BEGIN TRANSACTION;

DECLARE @Hash NVARCHAR(255) = (SELECT PasswordHash FROM dbo.Users WHERE Email = N'gestor.seed@seed.exemplo.com');
DECLARE @Rh INT = (SELECT Id FROM dbo.Users WHERE Email = N'rh.seed@seed.exemplo.com');

INSERT INTO dbo.Users (Email, PasswordHash, Role)
SELECT v.Email, @Hash, N'gestor'
FROM (VALUES (N'gestor3.seed@seed.exemplo.com'), (N'gestor.semdepto@seed.exemplo.com')) v(Email)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Users u WHERE u.Email = v.Email);

INSERT INTO dbo.UserDepartmentScopes (UserId, DepartmentId, CreatedBy)
SELECT u.Id, d.Id, @Rh
FROM (VALUES
  (N'gestor.seed@seed.exemplo.com',  N'Tecnologia'),
  (N'gestor2.seed@seed.exemplo.com', N'Atendimento'),
  (N'gestor3.seed@seed.exemplo.com', N'Comercial'),
  (N'gestor3.seed@seed.exemplo.com', N'Logística')
) v(Email, Dept)
JOIN dbo.Users u ON u.Email = v.Email
JOIN dbo.Departments d ON d.Name = v.Dept
WHERE NOT EXISTS (SELECT 1 FROM dbo.UserDepartmentScopes s WHERE s.UserId = u.Id AND s.DepartmentId = d.Id);

COMMIT TRANSACTION;
PRINT N'S09 concluído com sucesso.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH
GO

/* Conferência: cada gestor, seus departamentos e quantos colaboradores ATIVOS ele deveria ver */
SELECT u.Email AS Gestor, d.Name AS Departamento,
       (SELECT COUNT(*) FROM dbo.Employees e
         WHERE e.Department = d.Name AND e.Status = N'ativo'
           AND e.Registration LIKE N'S[0-9][0-9][0-9][0-9]') AS ColaboradoresAtivosDoSeed
FROM dbo.Users u
LEFT JOIN dbo.UserDepartmentScopes s ON s.UserId = u.Id
LEFT JOIN dbo.Departments d ON d.Id = s.DepartmentId
WHERE u.Role = N'gestor' AND u.Email LIKE N'%@seed.exemplo.com'
ORDER BY u.Email, d.Name;
SET NOEXEC OFF;
GO
