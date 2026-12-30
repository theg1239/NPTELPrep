CREATE TABLE "QuestionReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "courseCode" TEXT NOT NULL,
    "questionText" TEXT NOT NULL,
    "questionHash" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "reportedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "QuestionReport_courseCode_questionHash_reportedBy_key"
    ON "QuestionReport"("courseCode", "questionHash", "reportedBy");
