const messages = {
  shared: {
    generic: {
      incorrect: 'Incorrect',
    },
    types: {
      COMPETENCE_TREE: 'Competence Tree',
    },
  },
  pwa: {
    practiceQuiz: {
      adaptive: {
        assessmentAccess: {
          title: 'Adaptive assessments',
          start: 'Start',
          resume: 'Resume',
          result: 'View result',
          expired: 'Time expired — view result',
          NOT_STARTED: 'Not started',
          IN_PROGRESS: 'In progress',
          COMPLETED: 'Completed',
          EXPIRED: 'Time expired — view result',
          openAssessmentApp: 'Open the assessment app to take this quiz.',
          open: 'Open assessment app',
          loadError: 'Could not load adaptive assessments.',
        },
        intro: {
          title: 'Adaptive practice quiz',
          purpose:
            'Questions adapt to your responses to estimate your current competence level.',
          expectedLength:
            '{maximum, plural, one {The quiz has at most # question.} other {The quiz has at most # questions.}}',
          noBacktracking:
            'After submitting an answer, you cannot return to earlier questions.',
          resumable: 'You can leave the quiz and resume it later.',
          privacy:
            'Your result helps you choose what to practise next. Course instructors see only anonymous group results.',
          privacyAssessment:
            'Course instructors can see your result with your name.',
          repetitionAnytime: 'Repetition: any time',
          singleAttempt: 'One attempt',
          unfinishedAttempt:
            'You have an unfinished attempt. Resume it or start over.',
          unfinishedAttemptAssessment:
            'You have an unfinished attempt. Resume it to finish the quiz.',
        },
        question: {
          testingInfo: 'Testing info — not shown to students',
          testingInfoDescription:
            'Solutions and debugging data are enabled for this environment.',
          testingSolution: 'Solution',
          testingElement: 'Element',
          testingTags: 'Tags',
          testingNone: 'none',
          testingSubcompetence: 'Subcompetence',
          testingItemLevel: 'Item level',
          testingOverallEstimate: 'Current estimate (overall)',
          testingCompetenceEstimate: 'Competence estimate',
          testingSubcompetenceEstimate: 'Subcompetence estimate',
          testingNoEstimate: 'No estimate yet',
          testingNoLevel: 'no level',
          testingTentative: '(best guess)',
          testingEstimateDetails:
            'θ {theta} [{lower}, {upper}], SE {standardError}, {count, plural, one {# response} other {# responses}}',
          testingTrue: 'True',
          testingFalse: 'False',
          testingHistorySummary: 'Answers so far ({count})',
          testingHistoryEmpty: 'No answers yet in this attempt.',
          testingHistoryOrder: '#',
          testingHistoryElement: 'Element',
          testingHistoryArea: 'Competence › subcompetence',
          testingHistoryItemLevel: 'Item level',
          testingHistoryResult: 'Result',
          testingHistoryOverall: 'Overall θ after',
          testingResult: {
            CORRECT: 'correct',
            PARTIALLY_CORRECT: 'partially correct',
            INCORRECT: 'incorrect',
          },
          testingHistoryChart: 'Item level vs. competence estimate',
          testingHistoryChartNote:
            'Each marker is one answered item at its level, colored by competence. Dashed lines show the current estimate per competence; per-answer estimates per competence are not stored.',
          remainingTime: 'Time remaining: {time}',
          timeLimitReached: 'Time is up. Checking your result…',

          progress: 'Question {current}, at most {maximum}',
          timer: 'Elapsed {time}',
          status: {
            building: 'Building your competence profile',
            refining: 'Refining your competence profile',
          },
        },
        actions: {
          start: 'Start quiz',
          resume: 'Resume quiz',
          submit: 'Submit answer',
          startOver: 'Start over',
          startOverTitle: 'Start over?',
          startOverDescription:
            'Your current attempt and its responses will be discarded.',
          startOverConfirm: 'Start over',
          assessmentStartTitle: 'Start your only attempt?',
          assessmentStartDescription:
            'You can take this quiz once. After you start, you can leave and resume it, but you cannot start over. If there is a time limit, it keeps running while you are away.',
          practiceAgain: 'Practice again',
        },
        errors: {
          load: 'The adaptive practice quiz could not be loaded.',
          start: 'The quiz could not be started. Please try again.',
          resume: 'The quiz could not be resumed. Please try again.',
          startOver: 'A new attempt could not be started. Please try again.',
          submit: 'Your response could not be submitted. Please try again.',
          result: 'Your result could not be loaded. Please try again.',
          busy: 'The quiz is busy right now. Please try again in a moment.',
        },
        feedback: {
          correct: 'Correct',
          incorrect: 'Not correct yet',
          score: 'Score: {score}%',
        },
        unavailable: {
          title: 'Quiz unavailable',
          description: 'This adaptive practice quiz is currently unavailable.',
        },
        preview: {
          label: 'Preview',
          description:
            'You are viewing a preview of this adaptive practice quiz.',
        },
        validation: {
          numericRequired: 'Enter a number.',
          numericInvalid: 'Enter a valid number.',
          numericRange: 'Enter a value between {min} and {max}.',
          numericMin: 'Enter a value of at least {min}.',
          numericMax: 'Enter a value of at most {max}.',
          numericPercentRange: 'Enter a percentage between 0 and 100.',
          numericPercentAllowed: 'Percent input is accepted.',
          freeTextRequired: 'Enter an answer.',
          freeTextTooLong:
            '{maxLength, plural, one {Enter no more than # character.} other {Enter no more than # characters.}}',
        },
        result: {
          timeLimit: {
            zeroAnswered:
              'The time limit was reached before you submitted an answer. No level estimate is available.',
            answered:
              'The time limit was reached. Any result below is based only on the answers submitted before time ran out.',
          },
          placementPilot: {
            notice:
              'Experimental placement pilot: this result is an estimate for orientation and may change as the pilot is evaluated.',
            estimatedLevel: 'Estimated level: {level}',
            adjacentRange: 'Estimated adjacent range: {levels}',
            noEvidence: 'No estimated level is available yet',
            resultHelp:
              'This experimental pilot reports an estimated level or adjacent range for orientation.',
          },
          uncertainty: {
            title: 'Model-based estimated range',
            description:
              'A wider range means more uncertainty about your level. This is an estimate based on your answers, not a guarantee.',
          },

          retakeAvailableAt:
            'You can take this quiz again from {date}. Your current result remains available here.',
          retakeUnavailable:
            'Retakes are not enabled for this quiz. Your result remains available here.',
          title: 'Your result',
          headline: 'Your current level: {level}',
          incompleteHeadline: 'No complete result yet',
          notDetermined: {
            label: 'Level not yet determined',
            description:
              'This is an estimate, not yet a determined level. More answers would make it more certain.',
          },
          betweenHeadline: 'Between {levels}',
          poolLimitedHeadline: 'More suitable questions are needed',
          researchHeadline: 'Practice completed',
          incomplete:
            'There is not enough evidence to determine your overall level.',
          probability: '({probability}% probability)',
          answeredQuestions:
            '{count, plural, one {# question answered} other {# questions answered}}',
          classification: {
            CLASSIFIED: {
              label: 'Level determined',
              description:
                'The available evidence supports this level. The range below shows the remaining uncertainty.',
            },
            BETWEEN_LEVELS: {
              label: 'Between levels',
              description:
                'Your responses support two neighbouring levels. The range below shows where the result overlaps them.',
            },
            INSUFFICIENT_EVIDENCE: {
              label: 'Not enough evidence',
              description:
                'There is not yet enough evidence to report a dependable level.',
            },
            POOL_LIMITED: {
              label: 'Question pool limited',
              description:
                'The available questions could not narrow the estimate enough for a dependable level.',
            },
            RESEARCH_ONLY: {
              label: 'No proficiency result',
              description:
                'This session collected responses for calibration and does not report a proficiency level.',
            },
          },
          nextStep: {
            title: 'What to do next',
            CLASSIFIED:
              'Continue with material at this level and revisit any competence areas shown below it.',
            BETWEEN_LEVELS:
              'Practise the higher of the two levels, then repeat the quiz when you have more evidence.',
            INSUFFICIENT_EVIDENCE:
              'Practise across the competence areas and repeat the quiz to gather more evidence.',
            POOL_LIMITED:
              'Use the competence profile as orientation and ask your instructor for additional practice material.',
            RESEARCH_ONLY: '',
          },
          interpretation: {
            MASTERY: {
              headline: 'Highest demonstrated level: {level}',
              description:
                'The placement rule reports the highest level threshold reached by your estimate. Use the confidence and competence profile when interpreting it.',
            },
            NEAREST: {
              headline: 'Your level: {level}',
              description:
                'The diagnostic rule reports the level anchor nearest your current estimate. Use the confidence and competence profile when interpreting it.',
            },
          },
        },
        confidence: {
          label: 'Confidence',
          HIGH: 'High',
          MODERATE: 'Moderate',
          LOW: 'Low',
          INSUFFICIENT_DATA: 'Insufficient data',
        },
        nearBoundary: {
          label: 'Near a level boundary',
          description:
            'Your result is close to the boundary between two levels.',
        },
        stopReasons: {
          TIME_LIMIT: 'The quiz ended because the time limit was reached.',
          ABANDONED: 'This attempt was ended before it was completed.',
          CLASSIFIED: 'Your level could be estimated reliably.',
          ALL_ROOTS_CLASSIFIED:
            'The main competence areas could be estimated. Individual subcompetences may still need more answers.',
          TOTAL_QUESTION_CAP:
            'The quiz ended after the maximum number of questions.',
          NODE_QUESTION_CAP:
            'The question limit for a competence area was reached.',
          POOL_EXHAUSTED: 'No more suitable questions were available.',
          INSUFFICIENT_DATA:
            'There was not enough evidence for a complete result.',
        },
        mastery: {
          mastered: '{level} mastered',
          masteredNext: '{level} mastered – ready for {next}',
          notYetMastered: '{level} not yet fully mastered',
        },
        profile: {
          estimatedLevel: 'Estimated level: {level}',
          determinedLevel: 'Your level: {level}',
          roughLevel: 'Rough estimate: {level}',
          notEnoughAnswers: 'Too few answers here for a reliable estimate',
          likelyRange: 'Likely between {lower} and {upper}',
          likelyLevel: 'Likely {level}',
          certainty: {
            HIGH: 'High certainty',
            MEDIUM: 'Medium certainty',
            LOW: 'Low certainty',
          },
          notTested: 'Not tested',
          notTestedCompetences:
            '{count, plural, one {# competence not tested in this attempt} other {# competences not tested in this attempt}}',
          notTestedSubcompetences:
            '{count, plural, one {# subcompetence not tested in this attempt} other {# subcompetences not tested in this attempt}}',
          notTestedOutOfRange: 'Not tested — outside your level range',
          levelExact: '{level}',
          levelWithTolerance:
            '{level} (±{count, plural, one {# level} other {# levels}})',
          levelBelowRange:
            '{level} (below the levels this quiz has questions for)',
          levelAboveRange:
            '{level} (above the levels this quiz has questions for)',
          evidenceHelp:
            'Each row shows your estimated level in that area and how certain it is. The estimate gets more certain with more answers.',
          title: 'Competence profile',
          overall: 'Overall',
          responses: '{count, plural, one {# response} other {# responses}}',
          weightShare: 'Weight: {share}% of the overall level',
          insufficientData: 'Insufficient data',
          betweenLevels: 'Between {levels}',
          poolLimited: 'Question pool limited',
          researchOnly: 'No proficiency result',
          expand: 'Show details for {name}',
          collapse: 'Hide details for {name}',
        },
      },
    },
  },
  manage: {
    adaptiveActivitySummary: {
      title: 'Adaptive practice quiz',
      tree: 'Competence tree',
      notAssigned: 'No competence tree assigned yet',
      poolCount:
        '{count, plural, one {# element in the quiz question pool} other {# elements in the quiz question pool}}',
      treeCount:
        '{count, plural, one {# element assigned to the tree} other {# elements assigned to the tree}}',
    },
    general: {
      sortAscending: 'Sort ascending',
      sortDescending: 'Sort descending',
      selectAllElements: 'Select all elements',
      deselectAllElements: 'Deselect all elements',
    },
    activities: {
      adaptiveInfo: 'Adaptive question pool · individually selected questions',
    },
    elements: {
      adaptiveMapping: {
        selectTrees: 'Competence trees',
        multipleTreesHint:
          'Select one or more trees. Set a subcompetence and difficulty level for each selected tree.',
        enableAdaptive: 'Enable adaptive learning',
        disableHint:
          'Remove the tree assignments below to disable adaptive learning for this element. Existing published quizzes keep their saved questions.',

        title: 'Adaptive mapping',
        description:
          'Assign this element to a leaf subcompetence and level in one or more competence trees. Adaptive estimates count only fully correct answers as correct; partial scores count as incorrect.',
        unsupportedType:
          'Adaptive mapping is available only for numerical, single-choice, multiple-choice, KPRIM, and controlled-answer free-text questions.',
        saveElementFirst:
          'Save the element before changing its adaptive mappings.',
        assignDuringCreation: 'Assign to a competence tree',
        createAndAssign: 'Create element and assign',
        noTrees: 'No competence trees are available.',
        noAdditionalTrees: 'No additional competence trees match the search.',
        tree: 'Competence tree',
        searchTrees: 'Search competence trees',
        selectTree: 'Select a competence tree...',
        noAssignableLeaves:
          'This competence tree has no enabled leaf-level coverage to assign.',
        leaf: 'Leaf subcompetence',
        selectLeaf: 'Select a leaf subcompetence...',
        additionalLeaves: 'Additional leaf subcompetences',
        addAdditionalLeaf: 'Add another subcompetence',
        removeAdditionalLeaf: 'Remove subcompetence',
        additionalLeavesDraftOnly:
          'Additional subcompetences must belong to the same competence as the main subcompetence. The element is still asked at most once per attempt; its answer counts once for each mapped subcompetence.',
        level: 'Level',
        expectedDifficulty: 'Expected item difficulty',
        expectedDifficultyTooltip:
          'Choose the level at which you expect this item to be most informative. This initial estimate is replaced by an approved calibration.',
        selectLevel: 'Select a level...',
        enabled: 'Use in adaptive quizzes',
        enablePercentInput: 'Allow percentage input',
        selectedB: 'Selected difficulty (b)',
        defaultA: 'Default discrimination (a)',
        effectiveA: 'Effective discrimination (a)',
        inferredC: 'Inferred guessing (c)',
        choiceCount: 'Answer choices',
        notAssigned: 'Not assigned',
        add: 'Add mapping',
        remove: 'Remove mapping',
        save: 'Save mapping',
        assignmentErrors: {
          locked:
            'This competence tree is already used by a practice quiz. Duplicate the tree before adding this element.',
          coverage:
            'The selected leaf and level are no longer enabled. Choose an available leaf-level combination.',
          invalid:
            'This adaptive mapping is not valid. Review the selected leaf, level, and answer configuration.',
          unavailable:
            'This competence tree is no longer available to edit. Refresh the catalog or choose another tree.',
        },
        states: {
          archived: 'Archived',
          locked: 'Structurally locked',
          owner: 'Owned',
          readOnly: 'Read-only',
        },
      },
    },
    activityWizard: {
      adaptive: {
        loadFailed: 'The adaptive practice quiz could not be loaded.',
        mode: {
          label: 'Quiz mode',
          standard: 'Standard',
          adaptive: 'Adaptive',
          standardDescription:
            'Uses the question stacks and order configured in this quiz.',
          adaptiveDescription:
            'Selects questions dynamically from a linked competence tree and reports level-based results.',
          confirmTitle: 'Switch quiz mode?',
          confirmDescription:
            'Switching to {mode} mode removes the current mode-specific questions and settings. This cannot be undone.',
          confirmAction: 'Switch mode',
          rolloutUnavailable:
            'Adaptive learning is currently available only in selected pilot courses.',
        },
        preset: {
          DIAGNOSTIC: 'Diagnostic / self-assessment',
          PLACEMENT: 'Placement / mastery',
          PLACEMENT_UNAVAILABLE: 'Placement (not yet available)',
          RESEARCH: 'Research / calibration',
        },
        placementPilot: {
          label: 'Overall placement (pilot)',
          notice:
            'Experimental placement pilot: it uses the selected scale and provisional or calibrated item parameters, uses your configured question limit, and requires at least 4 responses per main competence.',
        },
        research: {
          nonClassifying:
            'Research mode collects responses for item calibration. It does not classify learners or show them a competence level.',
        },
        attemptPolicy: {
          FIRST_COMPLETED: 'First completed attempt',
          LATEST_COMPLETED: 'Latest completed attempt',
        },
        levelMapping: {
          MASTERY: 'Mastery threshold',
          NEAREST: 'Nearest level',
        },
        stopping: {
          pilotPolicy:
            'Stops early when the overall estimate is sufficiently concentrated after minimum coverage. Otherwise it continues to the question or time limit and may show a range. This pilot has not been empirically validated.',
          title: 'When should the quiz finish?',
          description:
            'The quiz can finish early once every enabled competence has enough evidence and the quiz is as certain about its level as required below.',
          maxQuestions: 'Maximum questions',
          maxQuestionsHint: 'The quiz never asks more than this limit.',
          certainty: 'Required certainty',
          certainty1: 'Within ±1 level (recommended)',
          certainty2: 'Within ±2 levels (shorter quiz)',
          certaintyExact: 'Exact level (rarely finishes early)',
          certaintyWithin:
            '{count, plural, one {Within ±# level} other {Within ±# levels}}',
          certaintyHint:
            'How sure the quiz must be before a competence counts as determined: the student is, with 80% certainty, within this many levels of the reported level. ±1 gives the more precise result; ±2 lets most students finish much earlier. An exact level is not offered because on fine scales it is almost never reached, so the quiz would always run to the maximum. Requires the upgraded adaptive engine; publishing fails with a clear message otherwise.',
          masteryShowFor: 'Show mastery for',
          masteryOff: 'Off',
          masteryLevel: 'Each level (e.g. B2.1)',
          masteryAbstractLevel: 'Abstract levels (e.g. B2)',
          masteryOffHint:
            'Results show only the level the estimate lies in, without a mastery indication.',
          masteryNoAbstractLevels:
            'This competence tree has no abstract levels, so mastery is shown for each level.',
          reachedFrom: 'Mastered from',
          reachedFromHint:
            'Where within a level the student counts as having mastered it (5–95%; recommended 70%). The result shows the level the estimate lies in, plus “mastered – ready for the next level” from this share of the level on, or “not yet fully mastered” below it. It only adds this indication: the questions asked, when the quiz stops and the reported level stay the same.',
          reachedFromAbstractHint:
            'Where within an abstract level the student counts as having mastered it (5–95%; recommended 70%), measured over all of its levels: with 70%, B1 counts as mastered from 70% of the range of B1.1 to B1.3. The result still shows the detailed level (e.g. B1.2) and adds “B1 mastered – ready for B2” or “B1 not yet fully mastered”. Levels without an abstract level show their own mastery. The questions asked, when the quiz stops and the reported level stay the same.',
          scalePolicy:
            'Confidence and early stopping follow the approved policy of the selected calibrated scale. The question and time limits below still apply.',
          enableTimeLimit: 'Also set a time limit',
          timeLimitMinutes: 'Maximum duration (minutes)',
          limitHint:
            'The first question or time limit reached ends the quiz, even if uncertainty remains. The result will include the available estimate and uncertainty.',
          coverage: 'Coverage settings (optional)',
          coverageHint:
            'Require some answers in each subcompetence before finishing early. 0 (recommended) lets the quiz ask where the result still needs evidence; higher values only work when subcompetences × minimum fit into the maximum questions, otherwise the quiz never finishes early. Leave the per-subcompetence maximum empty to use only the overall limit.',
          minPerLeaf: 'Minimum questions per subcompetence',
          maxPerLeaf: 'Maximum questions per subcompetence (optional)',
        },
        settings: {
          noPoints:
            'Adaptive practice quizzes do not award points or experience points.',
          preset: 'Preset',
          totalQuestionCap: 'Maximum questions',
          showTimer: 'Show timer',
          assessmentMode:
            'This is an assessment course: each student takes the quiz once, and course admins see results by name.',
          allowRetakes: 'Allow repeats',
          allowRetakesHelp:
            'On: students can take the quiz again right after finishing it, and their latest completed attempt counts. Off: each student takes the quiz once.',
          retakeStartFromPreviousResult: 'Start at last result',
          retakeStartFromPreviousResultHelp:
            "A retake begins with questions near the student's last result instead of the middle of the scale. The new result is calculated from the new answers only.",
          retakeStartMaxAgeDays: 'Use the last result for (days)',
          retakeStartMaxAgeDaysHelp:
            'An older result is ignored and the retake starts in the middle of the scale (1 to 365 days).',
          retakePreferNewQuestions: 'Prefer new questions',
          retakePreferNewQuestionsHelp:
            'Questions the student answered before come back only when no suitable new question is left. Subcompetences that do not fit the current level are still skipped.',
          randomizedRouting: 'Vary questions between students',
          randomizedRoutingHelp:
            'On (recommended): among the questions that fit the current estimate, the quiz varies which subcompetence comes next and which of several equally suitable questions is asked, so students see different questions. Off: subcompetences follow the order of the competence tree and the best-fitting question is always asked, so students who answer the same way get exactly the same questions. Switching it off requires the upgraded adaptive engine; publishing fails with a clear message otherwise.',
          attemptPolicy: 'Attempt used for results',
          advanced: 'Advanced adaptive settings',
          perLeafQuestionCap: 'Maximum questions per leaf',
          minQuestionsPerLeaf: 'Minimum questions per leaf',
          classificationZ: 'Classification z-value',
          levelMappingRule: 'Level mapping',
          topInformationRatio: 'Top-information pool ratio',
          defaultDiscrimination: 'Default discrimination (a)',
        },
        assignments: {
          title: 'Question pool',
          searchPlaceholder: 'Search by element name or ID...',
          allLeaves: 'All leaves',
          allLevels: 'All levels',
          state: {
            ALL: 'All states',
            ENABLED: 'Enabled',
            DISABLED: 'Disabled',
          },
          use: 'Use',
          element: 'Element',
          leaf: 'Leaf',
          level: 'Level',
          effective: 'Effective pool',
          discrimination: 'Discrimination (a)',
          included: 'Included',
          excluded: 'Excluded',
        },
        coverage: {
          title: 'Coverage readiness',
          leaf: 'Leaf',
        },
        hierarchy: {
          title: 'Quiz hierarchy',
          directIntent:
            'Changes here apply only to this quiz; the shared competence tree remains unchanged.',
          effectiveState: 'Effective state',
          competence: 'Competence',
          subcompetence: 'Subcompetence',
          weight: 'Weight',
          cap: 'Question cap',
          effectiveEnabled: 'Included',
          effectiveDisabled: 'Excluded',
          disableConfirmTitle: 'Exclude hierarchy branch?',
          disableConfirmDescription:
            'Exclude "{name}"? This also excludes {descendants, plural, one {# descendant node} other {# descendant nodes}} and {assignments, plural, one {# mapped element} other {# mapped elements}} from this quiz.',
          disableAction: 'Exclude branch',
        },
        setup: {
          enableTimeLimit: 'Set a time limit',
          timeLimitMinutes: 'Maximum duration (minutes)',
          timeLimitHint:
            'Starts with the first question and continues while paused or closed. Leave disabled for unlimited time.',

          title: 'Adaptive setup',
          tooltip:
            'Select a competence tree, configure the effective pool, and verify readiness.',
          tree: 'Competence tree',
          searchTrees: 'Search competence trees',
          selectTree: 'Select a competence tree...',
          linkedTrees: 'Linked to this course',
          ownedUnlinkedTrees: 'Your unlinked trees',
          loadMoreLinked: 'Load more linked trees',
          loadMoreOwned: 'Load more owned trees',
          linkSuccess: 'The competence tree was linked to the course.',
          linkFailed: 'The competence tree could not be linked to the course.',
          linkTree: 'Link to course',
          courseRequired:
            'Select a course before configuring adaptive delivery.',
          linkRequired:
            'Link the selected competence tree to this course before continuing.',
        },
        scale: {
          title: 'Scale and calibration',
          version: 'Scale version {version}',
          noActive:
            'This competence tree has no active scale. Create, review, and activate a scale before publishing.',
          legacyMeasurement:
            'This quiz still uses the legacy measurement model. Use active scale version {version} to configure Bayesian IRT.',
          newerActiveAvailable:
            'A newer active scale version {version} is available. Existing published attempts keep their original scale.',
          useActive: 'Use scale version {version}',
          standardSetting: 'Standard setting approved',
          empiricalValidation: 'Empirical holdout approved',
        },
        preview: {
          emptyResponse: 'The adaptive preview returned no data.',
          refresh: 'Refresh preview',
        },
        readiness: {
          notChecked: 'Readiness has not been checked yet.',
          ready: 'Ready to publish',
          notReady: 'Not ready to publish',
          stale: 'Preview out of date',
          expectedLength: 'Expected questions',
          duration: 'Estimated duration',
          minutes: '{value} min',
          roots: 'Enabled competences',
          leaves: 'Enabled leaves',
          assignments: 'Enabled assignments',
          errors: 'Blocking issues',
          warnings: 'Warnings',
          reachability: 'Root competence reachability',
          root: 'Root competence',
          available: 'Available items',
          allocated: 'Allocated questions',
          levels: 'Classifiable levels',
          minimumSe: 'Minimum reachable SE',
          coverageGroups: {
            summary: {
              ADAPTIVE_COVERAGE_CELL_EMPTY:
                '{count, plural, one {# enabled leaf and level combination has} other {# enabled leaf and level combinations have}} no enabled elements. The quiz asks no questions there; placement quizzes cannot be published until each has one. Add elements or switch off these combinations in the content blueprint of the competence tree.',
              ADAPTIVE_COVERAGE_BELOW_PRODUCT_MINIMUM:
                '{count, plural, one {# enabled leaf and level combination has} other {# enabled leaf and level combinations have}} fewer than the {minimumValue} independent, enabled, scorable elements that this quiz requires per combination.',
              ADAPTIVE_COVERAGE_BELOW_RECOMMENDED:
                '{count, plural, one {# enabled leaf and level combination has} other {# enabled leaf and level combinations have}} fewer than the recommended {minimumValue} elements. The quiz can still be published; with fewer alternatives, students see the same questions more often.',
              ADAPTIVE_COVERAGE_BELOW_TARGET:
                '{count, plural, one {# enabled leaf and level combination is} other {# enabled leaf and level combinations are}} below the target number of elements.',
            },
            cells: {
              ADAPTIVE_COVERAGE_CELL_EMPTY: '{cell}: no enabled elements',
              ADAPTIVE_COVERAGE_BELOW_PRODUCT_MINIMUM:
                '{cell}: {enabledAssignmentCount} of {minimumValue} elements',
              ADAPTIVE_COVERAGE_BELOW_RECOMMENDED:
                '{cell}: {enabledAssignmentCount} of {minimumValue} recommended elements',
              ADAPTIVE_COVERAGE_BELOW_TARGET:
                '{cell}: {enabledAssignmentCount} of {targetItemCount} elements',
            },
            examples:
              'Affected: {cells}{remaining, plural, =0 {} other { and # more}}.',
          },
          issues: {
            ADAPTIVE_COURSE_DISABLED:
              'Adaptive learning is not enabled for this course.',
            ADAPTIVE_COMPETENCE_TREE_UNAVAILABLE:
              'The competence tree was archived, deleted, or unlinked from this course.',
            ADAPTIVE_NO_ENABLED_COMPETENCE:
              'Enable at least one root competence.',
            ADAPTIVE_COMPETENCE_WITHOUT_ENABLED_LEAF:
              'The enabled competence "{nodeName}" has no enabled leaf.',
            ADAPTIVE_ITEM_UNAVAILABLE:
              'The element "{elementName}" was deleted and cannot be added to a new adaptive pool.',
            ADAPTIVE_ITEM_ACCESS_REVOKED:
              'The competence tree owner can no longer access the element "{elementName}". Restore access or duplicate the tree with an available element.',
            ADAPTIVE_ITEM_NOT_SCORABLE:
              'The element "{elementName}" has no controlled answer that can be graded adaptively.',
            ADAPTIVE_ITEM_PARAMETERS_INVALID:
              'The element "{elementName}" has invalid effective item parameters.',
            ADAPTIVE_COVERAGE_CELL_EMPTY:
              'This leaf and level combination has no enabled element, so the quiz asks no questions here. Placement quizzes need at least one.',
            ADAPTIVE_COVERAGE_BELOW_PRODUCT_MINIMUM:
              'This quiz requires {minimumValue} independent, enabled, scorable elements in this leaf and level combination; {enabledAssignmentCount} are available.',
            ADAPTIVE_COVERAGE_BELOW_RECOMMENDED:
              '{minimumValue} independent, enabled, scorable elements are recommended in this leaf and level combination; {enabledAssignmentCount} are available. The quiz can still be published.',
            ADAPTIVE_COVERAGE_MINIMUM_BELOW_RECOMMENDED:
              'Each enabled leaf and level combination needs only {minimumValue} {minimumValue, plural, one {element} other {elements}}. {maximumValue} are recommended so that the quiz has enough alternative questions in every combination.',
            ADAPTIVE_COVERAGE_CELL_MINIMUM_INVALID:
              'The minimum number of elements per cell must be a whole number between {minimumValue} and {maximumValue}.',
            ADAPTIVE_COVERAGE_BELOW_TARGET:
              'The target is {targetItemCount} elements, but only {enabledAssignmentCount} {enabledAssignmentCount, plural, one {element is} other {elements are}} available.',
            ADAPTIVE_MINIMUM_EVIDENCE_UNREACHABLE:
              'The leaf "{nodeName}" requires {requiredQuestionCount} questions, but only {availableItemCount} enabled elements are available.',
            ADAPTIVE_MINIMUM_EVIDENCE_CAPPED:
              'The node "{nodeName}" requires {requiredQuestionCount} questions, but its effective cap is {effectiveQuestionCap}.',
            ADAPTIVE_MULTIPLE_SUBCOMPETENCES_DRAFT_ONLY:
              'Elements mapped to multiple subcompetences require the standard adaptive quiz or Placement with a competence scale. Other quiz modes do not support these mappings.',
            ADAPTIVE_ASSIGNMENT_ADDITIONAL_LEAVES_INVALID:
              'An element has invalid additional subcompetences. Choose distinct subcompetences without further subcompetences beneath them.',
            ADAPTIVE_ASSIGNMENT_ADDITIONAL_LEAF_OTHER_ROOT:
              'An element can only also count for subcompetences of the same competence as its main subcompetence. Remove subcompetences of other competences in the competence tree.',
            ADAPTIVE_PLACEMENT_PILOT_LIMITS_INVALID:
              'Placement samples subcompetences. Remove question limits on individual subcompetences to continue.',
            ADAPTIVE_ROOT_MINIMUM_EVIDENCE_CAPPED:
              'Allow at least {requiredQuestionCount} questions so every main competence can receive four answers. The current limit is {totalQuestionCap}.',
            ADAPTIVE_ROOT_MINIMUM_EVIDENCE_UNREACHABLE:
              'The competence "{nodeName}" needs at least four available questions and a question limit of four or more.',
            ADAPTIVE_GLOBAL_MINIMUM_EVIDENCE_CAPPED:
              'The enabled leaves require {requiredQuestionCount} questions, but the total cap is {totalQuestionCap}.',
            ADAPTIVE_SUBCOMPETENCE_SAMPLING:
              'Each student is tested on about {coveredLeafCount} of {leafCount} {rootName} subcompetences ({allocatedQuestionCount} questions, {questionsPerLeaf} per subcompetence). The {rootName} result uses all of a student’s answers in this competence; subcompetences a student did not receive are shown as not tested.',
            ADAPTIVE_SUBCOMPETENCE_SAMPLING_UNREACHABLE:
              'The competence "{rootName}" receives only {allocatedQuestionCount} of the total questions, fewer than the {questionsPerLeaf} needed to test one subcompetence. Increase the total question cap, lower the minimum questions per subcompetence, or adjust the competence weights.',
            ADAPTIVE_CLASSIFICATION_BANDS_UNREACHABLE:
              'The planning estimate supports a precise result in {classifiableLevelCount} of {levelCount} levels for "{nodeName}". With this question limit, some results may remain uncertain.',
            ADAPTIVE_CLASSIFICATION_TOLERANCE_SUGGESTED:
              'With these questions, no exact level of "{nodeName}" ({levelCount} levels) can be determined. Consider setting the required certainty to “Within ±1 level”.',
            ADAPTIVE_TIME_BUDGET_EXCEEDED:
              'The coverage is expected to take about {estimatedDurationMinutes} minutes using {secondsPerItem} seconds per item.',
            ADAPTIVE_CONFIG_INTEGER_RANGE:
              'The setting {field} must be a whole number between {minimumValue} and {maximumValue}.',
            ADAPTIVE_PER_LEAF_CAP_INVALID:
              'The per-leaf cap must be positive and no larger than the total cap of {totalQuestionCap}.',
            ADAPTIVE_MIN_QUESTIONS_EXCEEDS_TOTAL:
              'The minimum questions per leaf cannot exceed the total cap of {totalQuestionCap}.',
            ADAPTIVE_CLASSIFICATION_Z_INVALID:
              'The classification z-value must be greater than 0 and at most {maximumValue}.',
            ADAPTIVE_TOP_INFORMATION_RATIO_INVALID:
              'The top-information ratio must be greater than 0 and at most {maximumValue}.',
            ADAPTIVE_DEFAULT_DISCRIMINATION_INVALID:
              'Default discrimination must be greater than 0 and at most {maximumValue}.',
            ADAPTIVE_STACKS_FORBIDDEN:
              'Adaptive practice quizzes cannot contain standard question stacks.',
            ADAPTIVE_RESEARCH_SETTINGS_FORBIDDEN:
              'Advanced research settings are available only with the research preset.',
            ADAPTIVE_ASSIGNMENT_INVALID:
              'Assignment {assignmentId} does not have a supported element type and valid level.',
            ADAPTIVE_NODE_OVERRIDE_INVALID:
              'Node override {nodeId} is duplicated or does not belong to the selected tree.',
            ADAPTIVE_NON_ROOT_WEIGHT_FORBIDDEN:
              'Quiz weights can be set only for root competences.',
            ADAPTIVE_NODE_CAP_INVALID:
              'Node question caps must be whole numbers between 1 and {maximumValue}.',
            ADAPTIVE_ELEMENT_OVERRIDE_INVALID:
              'Element override {assignmentId} is duplicated or does not belong to the selected tree.',
            ADAPTIVE_DISCRIMINATION_OVERRIDE_FORBIDDEN:
              'Quiz-specific discrimination overrides require the research preset.',
            ADAPTIVE_DISCRIMINATION_OVERRIDE_INVALID:
              'Discrimination must be greater than 0 and at most {maximumValue}.',
            ADAPTIVE_ROOT_WEIGHT_INVALID:
              'The enabled competence "{nodeName}" needs a positive finite weight.',
            ADAPTIVE_CONFIG_MISSING:
              'The adaptive practice quiz configuration was not found.',
            ADAPTIVE_V2_SCALE_NOT_ACTIVE:
              'The selected competence scale is not active or is no longer supported.',
            ADAPTIVE_V2_PLACEMENT_UNAVAILABLE:
              'Placement is not yet available for calibrated adaptive quizzes. Select Diagnostic or Research.',
            ADAPTIVE_V2_CALIBRATION_MISSING:
              'The element "{elementName}" needs an approved calibration for the selected scale.',
            ADAPTIVE_V2_CALIBRATION_VERSION_MISMATCH:
              'The element "{elementName}" changed after calibration. Import a calibration for its current version.',
            ADAPTIVE_V2_CALIBRATION_FLAGGED:
              'The element "{elementName}" was excluded by calibration review.',
            ADAPTIVE_V2_INFORMATION_GAP:
              'The calibrated item bank has too little information near a level boundary.',
            ADAPTIVE_V2_CUT_SCORE_UNREACHABLE:
              'The calibrated item bank does not contain suitable questions near a level boundary.',
            ADAPTIVE_V2_RESEARCH_ANCHORS_REQUIRED:
              'Every enabled leaf and level band needs at least one calibrated anchor item for Research.',
            ADAPTIVE_V2_RESEARCH_DESIGN_DISCONNECTED:
              'Research needs calibration collection enabled for the course and at least one eligible field-test item.',
            ADAPTIVE_V2_EMPIRICAL_VALIDATION_REQUIRED:
              'Diagnostic publication requires independently approved holdout validation.',
            ADAPTIVE_V2_EMPIRICAL_VALIDATION_FAILED:
              'The empirical validation has not passed the release criteria for Diagnostic publication.',
            ADAPTIVE_V2_EMPIRICAL_VALIDATION_STALE:
              'The approved empirical validation does not match the current calibrated item bank.',
            unknown: 'The adaptive configuration contains an unknown issue.',
          },
        },
        validation: {
          number: 'Enter a valid number.',
          required: 'This field is required.',
          integer: 'Enter a whole number.',
          positive: 'Enter a value greater than 0.',
          questionCapMax: 'Enter no more than 1000 questions.',
          levelReachedFromRange: 'Enter a whole percentage from 5 to 95.',
          classificationZMax: 'Enter a value no greater than 5.',
          ratioMax: 'Enter a value no greater than 1.',
          cellMinimumRange: 'Enter a whole number between {min} and {max}.',
          discriminationMax: 'Enter a value no greater than 10.',
          treeRequired: 'Select a competence tree.',
          courseNotEnabled:
            'Select a course that is enabled for the adaptive-learning pilot.',
          nonNegative: 'Enter 0 or a positive value.',
        },
      },
    },
    adaptivePublication: {
      immediateOnly:
        '"{title}" can currently be published only immediately. Scheduling is unavailable for adaptive practice quizzes.',
      checkingReadiness: 'Checking publication readiness...',
      emptyResponse: 'Publishing the adaptive practice quiz returned no data.',
      publishFailed: 'The adaptive practice quiz could not be published.',
      researchNonClassifying:
        'Research mode collects response data for calibration. Students will not receive a competence classification or level result.',
      researchConfirmation:
        'I understand that this publication is for calibration data collection and does not classify students.',
    },
    evaluation: {
      adaptive: {
        levelReachedFrom: {
          nearest: 'of the level · no indication',
          ofTheLevel: 'of the level',
          invalid: 'Enter a whole number from {min} to {max}.',
        },
        title: 'Adaptive cohort results',
        attemptSummary: 'Attempt summary',
        attempts: {
          total: 'Total',
          completed: 'Completed results',
          inProgress: 'In progress',
          abandoned: 'Abandoned',
          classified: 'Level determined',
          stoppedClassified: 'Stopped early: level determined',
          betweenLevels: 'Between levels',
          insufficientEvidence: 'Insufficient evidence',
          poolLimited: 'Question pool limited',
          researchOnly: 'Research only',
          capped: 'Stopped at the question cap',
          poolExhausted: 'Question pool exhausted',
          stoppedInsufficientData: 'Stopped with insufficient data',
          insufficientData: 'Insufficient data',
          nearBoundary: 'Near a level boundary',
        },
        distributionEstimates: {
          description:
            'All available level estimates for this area are shown, including quizzes that reached the question limit. Certainty is assessed separately for each area.',
          determined: 'Level determined',
          provisional: 'Provisional estimate',
          empty: 'No level estimates are available for this area yet.',
          barLabel:
            '{level}: {determined} determined, {provisional} provisional',
          counts: '{determined} determined · {provisional} provisional',
          levelBelowRange: '{level} (below the levels with questions)',
          levelAboveRange: '{level} (above the levels with questions)',
          included:
            '{count} results with an estimate for this area. Bar lengths show their share of these results.',
          excluded:
            '{count} results without a usable estimate for this area are not shown.',
          notTested:
            '{count, plural, one {# result did not test this area} other {# results did not test this area}} (no questions were served, for example because of subcompetence sampling). Untested results are not counted as estimates.',
          outOfRange:
            '{count, plural, one {Of these, # result skipped this area because it was outside the student’s level range.} other {Of these, # results skipped this area because it was outside the student’s level range.}}',
        },
        distributionStatuses: {
          betweenLevels: 'Between levels',
          insufficientEvidence: 'Insufficient evidence',
          poolLimited: 'Question pool limited',
          researchOnly: 'Research only',
        },
        stopSummary: 'Stopping outcomes',
        qualitySummary: 'Quality flags',
        suppressedValue: '-',
        notEnoughData: 'Not enough data',
        suppression: {
          cohort:
            'A dash (-) means no result is available yet; it does not mean zero.',
          summary:
            'Outcome counts are available after a participant completes the quiz.',
          distribution:
            'This distribution is available after a participant completes the quiz.',
          pilot:
            '“Not enough data” means there is not enough evidence to calculate the metric.',
        },
        pilot: {
          itemOverview: 'Element overview',
          itemCount: '{count} elements',
          itemOverviewHelp:
            'Expand a competence and subcompetence to inspect its elements. Each list shows 10 elements per page by default.',
          unassignedItems: 'Other elements',
          sortBy: 'Sort elements by',
          sortOptions: {
            default: 'Default order',
            nameAsc: 'Name (A–Z)',
            nameDesc: 'Name (Z–A)',
            responsesDesc: 'Most responses',
            responsesAsc: 'Fewest responses',
          },
          questionDistribution: 'Questions answered',
          timeDistribution: 'Completion time',
          boxPlotHelp:
            'Box: middle 50% · Line: median · Whiskers: minimum and maximum',
          boxPlotCount: '{count} completed results',
          boxPlotDurationNote:
            'Only results with a recorded completion time are included.',
          boxPlotEmpty: 'No recorded values available.',
          boxPlotMin: 'Minimum',
          boxPlotQ1: '25th percentile',
          boxPlotMedian: 'Median',
          boxPlotQ3: '75th percentile',
          boxPlotMax: 'Maximum',
          boxPlotTimeFormat: 'HH:MM:SS',

          title: 'Pilot quality monitoring',
          description:
            'Aggregate indicators for form length, exposure, and descriptive item fit. They do not recalibrate items or replace teaching review.',
          medianQuestions: 'Median questions',
          p95Questions: '95th percentile questions',
          medianDuration: 'Median completion time',
          p95Duration: '95th percentile completion time',
          nearBoundaryRate: 'Near-boundary rate',
          responseIntegrity: 'Response-count integrity',
          durationCompleteness: 'Duration completeness',
          issueDetected: 'Issue detected',
          noIssue: 'No issue',
          responseCountMismatch:
            'Stored estimates and canonical response rows do not agree. Investigate this data-integrity warning before interpreting the pilot.',
          durationMissing:
            'At least one selected attempt has no complete client-reported duration.',
          columnHelp: {
            item: 'The question as it appeared in the published quiz.',
            competence:
              'The competence and subcompetence assessed by this question.',
            level:
              'The level assigned to the question in the published question bank.',
            responses:
              'Number of responses to this question in the released cohort.',
            exposure:
              'Share of released participants who received this question. Adaptive selection means not everyone sees every question.',
            observed: 'Percentage of responses graded correct.',
            expected:
              'Average probability of a correct answer predicted by the model, using each participant’s earlier answers and the question parameters. This is a model estimate, not a target pass rate.',
            residual:
              'Observed correct minus model-predicted correct, in percentage points. Positive means more correct answers than predicted. Requires at least 30 responses and sufficient group sizes. Descriptive only; not a significance test.',
            flags:
              'High exposure means this question was shown to more than 40% of participants in this report. This is a review hint, not an error; adaptive selection can use some questions more often.',
          },
          item: 'Item',
          competence: 'Competence path',
          level: 'Level',
          responses: 'Responses',
          exposure: 'Exposure',
          observed: 'Observed correct',
          expected: 'Model-predicted correct',
          residual: 'Difference (pp)',
          flags: 'Review flags',
          highExposure: 'High exposure',
          reviewFit: 'Review fit',
          notEnoughResponses: 'Not enough responses',
          noFlags: 'None',
        },
        overallDistribution: 'Overall level distribution',
        rootDistributions: 'Competence distributions',
        insufficientData: 'Insufficient data',
        noDistributionData: 'No distribution data is available yet.',
        expandNode: 'Expand {node}',
        collapseNode: 'Collapse {node}',
        weightShare: 'Weight: {share}% of the overall level',
        dryRuns: {
          title: 'Dry runs',
          testingOnly: 'Testing only',
          description:
            'Run simulated students through this quiz before real students take it, to see how often it finds their true level and how many questions it needs. Stop settings can be changed per run; the quiz itself stays unchanged. Dry runs are not part of any results.',
          unavailable:
            'Publish the quiz (IRT v1) to start a dry run. Dry runs use the current publication.',
          form: {
            studentsGroup: 'Simulated students',
            trueLevelsHint:
              'Evenly over a range: the students are spread evenly over these levels, for an overview of the whole scale. One fixed level: all students have this level, for a close look at one spot of the scale.',
            competencesHint:
              'Same level in all: each student is equally good in every competence. Independent: each competence gets its own random level, like an uneven real profile.',
            answerModelHint:
              'Ideal pattern: right up to the true level, wrong above it; the noise flips single answers. Shows the algorithm at its best. Realistic: each answer is random, with the chance of a right answer the model expects (high on easy questions, about half near the student’s level, low on hard ones). Closer to real students.',
            seed: 'Seed (optional)',
            seedPlaceholder: 'random',
            seedHint:
              'Decides which random students are simulated. The same seed with the same student settings gives exactly the same students, so you can compare stop settings fairly. Leave it empty for new random students; every run shows the seed it used.',
            seedInvalid: 'Up to 64 letters, digits, hyphens or underscores.',
            stopSettings: 'Stop settings (prefilled from the quiz)',
            totalQuestionCapHint:
              'An attempt ends after at most this many questions, even if the level is not certain yet.',
            reachedFromHint:
              'Where within a level the student counts as having mastered it. The result shows “mastered” or “not yet mastered” next to the reported level, and the dashed line in each student’s picture marks it. It does not change the questions, the stop or the reported level.',
            minQuestionsPerLeafHint:
              'Each subcompetence that matters for the student gets at least this many questions before the quiz may stop.',
            title: 'New dry run',
            students: 'Students',
            studentsHint: 'Up to {max} simulated students per run.',
            studentsInvalid: 'Choose between 1 and {max} students.',
            trueLevels: 'True levels',
            EVEN: 'Evenly over a range',
            FIXED: 'One fixed level',
            rangeInvalid: 'The first level must not be above the second.',
            answerModel: 'Student answers',
            answerModelIDEAL: 'Ideal pattern',
            answerModelREALISTIC: 'Realistic',
            noise: 'Noise: {noise}%',
            noiseHint:
              'Chance that a single answer is the opposite of the ideal pattern.',
            competences: 'Competences',
            SAME_LEVEL: 'Same level in all',
            INDEPENDENT: 'Independent per competence',
            totalQuestionCap: 'Maximum questions',
            capInvalid: 'Choose between 1 and 1000.',
            tooLarge: 'Students × maximum questions may not exceed {max}.',
            reachedFrom: 'Mastered from',
            minQuestionsPerLeaf: 'Minimum per subcompetence',
            minInvalid: 'Choose a number between 0 and the maximum questions.',
            start: 'Start dry run',
          },
          result: {
            exactTooltip:
              'Share of results that match the true level exactly (sublevel, e.g. B1.2).',
            withinOneTooltip:
              'Share of results at most one sublevel away from the true level.',
            biasTooltip:
              'Average difference between the reported and the true level, in sublevels. +0.3 means the quiz reports on average about a third of a sublevel too high; 0 means no systematic error in either direction.',
            questionsTooltip:
              'Questions an attempt needed on average, over all competences.',
            determinedTooltip:
              'Share of competences for which the quiz was sure enough to stop early, instead of reaching the question limit.',
            seed: 'Seed',
            useSeed: 'Use this seed',
            useSeedHint:
              'Puts this seed into the form above. Keep the student settings, change the stop settings and start: the new run gets the same students.',
            tabOverview: 'Overview',
            tabStudents: 'Students',
            tabQuestions: 'Questions and stops',
            engine: 'Engine: {revision}',
            title: 'Dry run #{number}',
            meta: '{students} students · true levels {levels} · {realistic, select, yes {realistic answers} other {{noise}% noise}} · {competences} · {date} · {seconds} s',
            settings:
              'max. {cap} questions · certainty {precision, select, 0 {exact} other {±{precision}}} · {confidence}% confidence · min. {minPerLeaf} per subcompetence · {reachedFrom, select, 0 {no mastery indication} other {mastered from {reachedFrom}%}}',
            olderPublication:
              'This run used an earlier publication of the quiz.',
            exact: 'Exact level',
            withinOne: 'Within ±1 level',
            bias: 'Bias',
            biasHint: 'in levels, + = too high',
            questions: 'Questions per attempt',
            questionsHint: 'median {median}, max. {max}',
            determined: 'Level determined',
            competence: 'Competence',
            levelsView: 'Show true and reported levels as',
            levelsViewCHART: 'Chart',
            levelsViewTABLE: 'Table',
            confusion: 'True and reported levels',
            confusionHint:
              'Rows: true level, columns: reported level, at sublevel precision. Green = exact, amber = one sublevel off, red = further off. The last column is the share of exact results per true level.',
            trueReported: 'True ↓ / reported →',
            notReported: 'none',
            trueLevel: 'true {level}',
            stopReasons: 'Why attempts stopped',
            itemUse: 'Question use',
            itemUseSummary:
              '{used} of {pool} questions used, {unused} never used · {flipped} of the answers flipped by noise. Most used:',
            export: 'CSV',
          },
          chart: {
            title: 'True and reported levels per student',
            clickHint: 'Click a dot to open that student.',
            hint: 'One dot per student and competence. Left to right: where the student truly is. Bottom to top: where the quiz placed them; the horizontal stripes are the reported levels. A dot inside the green box of its column got its true level. Click a dot to open the student.',
            hintIdeal:
              'A true level covers what the quiz reports as that level. Ideal-pattern students sit in the middle of it, spread a little so equal students stay visible.',
            hintRealistic:
              'A true level covers what the quiz reports as that level. Realistic students sit at their simulated true ability inside it.',
            overall: 'Overall level',
            pooled: 'All competences (pooled)',
            noScale:
              'The levels of this run are not available, so the overall level cannot be compared. Choose a competence instead.',
            agreementTitle: '{count} results',
            hintOverall:
              "Overall level: one dot per student. The quiz's overall estimate is the average of the competence estimates, so the true overall level is the level that the average of the student's true competence abilities falls into.",
            xAxis: 'True level',
            yAxis: 'Estimate (reported level)',
            loading: 'Loading the students…',
            point:
              'Student #{index} · {competence}: true {trueLevel} → reported {reported}',
            legend: {
              right: 'right level',
              oneOff: 'one level off',
              moreOff: 'more than one off',
              zone: 'right zone',
            },
            student: {
              title: 'True and reported level per competence',
              hint: 'The result is right when the green line (true ability) lies inside the blue box (reported level). The curve shows where the student probably is: the higher, the more likely. The dark line is the estimate (θ); the dashed line marks where the level counts as mastered.',
              truth: 'True level {level}',
              reported: 'Reported level {level}',
              thetaLabel: 'θ {theta}',
              masteryMarkAt:
                'Mastered from here on: θ {theta} (mastery mark of the level)',
              summary: {
                reported: 'reported',
                mastered: 'mastered',
                notMastered: 'not yet mastered',
                theta: 'θ {theta} ± {se}',
                into: '{share}% into {level} (mastered from θ {mark})',
                trueTheta: 'true θ {theta}',
                true: 'true {level}',
                correct: '✓ right',
                tooHigh: '{count} too high',
                tooLow: '{count} too low',
                withinOne: '{probability}% chance it is within ±1 level',
              },
              legend: {
                trueTheta: 'true ability (θ)',
                reported: 'reported level',
                curve: 'where the student probably is',
                estimate: 'estimate (θ)',
                masteryMark: 'mastered from ({share}% of the level)',
              },
            },
          },
          students: {
            rowHint: 'Chance that the student is exactly at the reported level',
            hint: 'Open a student to see why each result came out the way it did: which questions were asked, which answers the true level predicts, and how the level moved after each answer.',
            student: 'Student',
            competences: 'True → reported level',
            overall: 'Overall',
            questions: 'Questions',
            unexpectedAnswers: 'Unexpected answers',
            stop: 'Stop',
            determined: 'Sure enough to stop early',
            notDetermined: 'Not sure enough to stop early',
            determinedHint:
              'The quiz was sure enough about this competence to stop asking about it before the question limit.',
            notDeterminedHint:
              'The quiz was never sure enough to stop early and asked until the end. The level shown is still its best guess.',
            explain: {
              result: '<strong>Result: {result}</strong> —',
              correct: 'correct.',
              tooHigh:
                '{count, plural, one {# level too high.} other {# levels too high.}}',
              tooLow:
                '{count, plural, one {# level too low.} other {# levels too low.}}',
              trueLevel: '(The simulated student is {level}.)',
              why: 'Why:',
              howSure: 'How sure:',
              splitExactly: '{probability}% exactly {level}',
              splitHigher: '{probability}% higher (mostly {level})',
              splitLower: '{probability}% lower (mostly {level})',
            },
            patterns: {
              NONE: 'No question was asked for this competence.',
              ALL_CORRECT:
                'all {count} answers right, up to {highest}. With no wrong answer, the quiz cannot tell how far up the student goes and settles on {result}.',
              ALL_WRONG:
                'all {count} answers wrong, down to {lowest}. With no right answer, the quiz cannot tell how far down the student goes and settles on {result}.',
              CLEAR_BOUNDARY:
                'all questions up to {highest} right, from {lowest} on wrong.',
              CLEAR_BOUNDARYBELOW:
                'all questions up to {highest} right, from {lowest} on wrong, but too few right answers at {highest} to count it as reached.',
              CLEAR_BOUNDARYABOVE:
                'all questions up to {highest} right, from {lowest} on wrong, and close enough to {lowest} to count as {result}.',
              MIXED:
                'mixed answers: right up to {highest}, but already some wrong from {lowest} on. The quiz weighs both and settles on {result}.',
            },
            farNote:
              '{start, select, previous {The questions started at {first}, where the previous competence ended, and} other {The questions started at {first} and}} only {near} of {count} were within one level of {trueLevel}, so the quiz had too little evidence near the student.',
            levelBelow: 'below {level}',
            levelAbove: 'above {level}',
            boundHint:
              'Only wrong (or only right) answers so far: the student is below the easiest wrong (or above the hardest right) question, but how far is not known yet. The quiz then reports the end of the scale.',
            unexpectedNote:
              '{count, plural, one {# answer did} other {# answers did}} not match the true level.',
            questionLevel: 'Question level',
            expected: 'Expected',
            answer: 'Answer',
            roughHint:
              'Rough: fewer than 4 answers in this competence so far, so no level is reported yet.',
            subcompetence: 'Subcompetence',
            levelAfter: 'Level after',
            question: 'Question',
            correct: 'correct',
            incorrect: 'incorrect',
            unexpected: 'unexpected',
            tags: {
              ALL_CORRECT: 'only correct answers',
              ALL_WRONG: 'only wrong answers',
            },
          },
          runs: {
            title: 'Saved dry runs',
            scrollHint:
              'The latest {visible} are shown; scroll the list for {older, plural, one {# older run} other {# older runs}}.',
            empty: 'No dry run yet.',
            run: 'Run',
            settings: 'Settings',
            spec: '{students} students · {realistic, select, yes {realistic answers} other {{noise}% noise}}',
            select: 'Select run #{number} for comparison',
            compare: 'Compare 2 runs',
            hideCompare: 'Hide comparison',
            compareTitle: 'Run #{first} and run #{second}',
            delete: 'Delete',
          },
          stopReasons: {
            CLASSIFIED: 'Level determined',
            ALL_ROOTS_CLASSIFIED: 'All competences determined',
            TOTAL_QUESTION_CAP: 'Question cap reached',
            NODE_QUESTION_CAP: 'Competence cap reached',
            POOL_EXHAUSTED: 'No questions left',
            INSUFFICIENT_DATA: 'Not enough data',
            ABANDONED: 'Abandoned',
          },
        },
        courseResults: {
          title: 'Adaptive quizzes',
          description:
            'Adaptive quizzes give a level per competence instead of points. They do not count towards the points, corrections and reports on this page.',
          loadError: 'The adaptive quizzes could not be loaded.',
          finished: '{completed} of {total} students finished',
          completedOn: 'Completed on {date}',
          timeRanOutOn: 'Completed on {date} (time ran out)',
          open: 'Results per student and CSV',
        },
        studentResults: {
          title: 'Results per student',
          summary: '{completed} of {total} students have finished the quiz.',
          loadError: 'The results per student could not be loaded.',
          noAccess:
            'Only admins of the assessment course can see results by name.',
          expired:
            '{count, plural, one {# attempt ran out of time and was not closed. Close it to see its result.} other {# attempts ran out of time and were not closed. Close them to see their results.}}',
          finalize: 'Close expired attempts',
          finalizeError:
            'Not all expired attempts could be closed. Please try again.',
          roughLevel: '{level} (rough estimate)',
          notDetermined: 'Not enough answers',
          timeRanOut: 'Completed (time ran out)',
          columns: {
            name: 'Name',
            surname: 'Surname',
            givenName: 'Given name',
            email: 'Email',
            matriculationNumber: 'Matriculation number',
            status: 'Status',
            level: 'Overall level',
            confidence: 'Certainty',
            answeredQuestions: 'Questions answered',
            duration: 'Time from start to finish',
            completedAt: 'Completed',
          },
          status: {
            NOT_STARTED: 'Not started',
            IN_PROGRESS: 'In progress',
            EXPIRED: 'Time expired',
            COMPLETED: 'Completed',
          },
          confidence: {
            HIGH: 'High',
            MODERATE: 'Moderate',
            LOW: 'Low',
            INSUFFICIENT_DATA: '-',
          },
        },
        attemptDiagnostics: {
          scrollHint:
            'The latest {visible} are shown; scroll the list for {older, plural, one {# older attempt} other {# older attempts}}.',
          versions: {
            title: 'Algorithm versions',
            tooltip:
              'Which version of the algorithm the completed attempts ran on, and when. A version is the quiz publication (with the stop settings frozen at publishing), the engine build and the estimator. A new row starts whenever the quiz is published again or a new engine is deployed. Attempts before the engine was recorded show “not recorded”.',
            publication: 'Publication',
            publicationVersion: 'v{version}',
            current: 'current',
            publishedAt: 'published {date}',
            settings: 'Stop settings',
            engine: 'Engine',
            estimator: 'Estimator',
            attempts: 'Attempts',
            period: 'Started',
            unknown: 'unknown',
            notRecorded: 'not recorded',
            fixedRouting: 'same questions for the same answers',
          },
          title: 'Attempts (testing environment)',
          description:
            'How each attempt was evaluated, question by question. Only available in testing environments; students appear as pseudonymous codes. Open an attempt to review its result.',
          filter: {
            ALL: 'All attempts',
            NOT_REVIEWED: 'Not reviewed',
            REVIEWED: 'Reviewed',
            UNRELIABLE: 'Quality: unreliable',
            CHECK: 'Quality: check',
            GOOD: 'Quality: good',
          },
          engineRevision: 'Engine: {revision}',
          engineShort: 'engine {revision}',
          exportAll: 'Export answers (CSV)',
          exportAttempt: 'Export this attempt (CSV)',
          accuracy: {
            none: 'No attempt reviewed yet. Open an attempt and record the level you expected to measure how accurate the results are.',
            reviewed: 'Reviewed attempts',
            asExpected: 'As expected',
            exact: 'Exact level',
            withinOne: 'Within ±1 level',
            meanDifference: 'Mean difference (levels)',
            help: 'Compares {comparisons, plural, one {# estimated level} other {# estimated levels}} (overall and per competence) with the levels you expected. Positive mean difference: results too high. Verdicts: {tooHigh} too high, {tooLow} too low, {unsure} unsure.',
          },
          backfill: {
            notice:
              '{count, plural, one {# attempt predates} other {# attempts predate}} the stored estimates per answer.',
            run: 'Compute missing estimates',
            result:
              'Updated {updated, plural, one {# attempt} other {# attempts}}; {failed} failed; {differing} would be routed differently by the current calculation service.',
            attempt:
              'Some answers of this attempt have no stored estimate yet. Compute the missing estimates above.',
          },
          earlierPublications:
            '{count, plural, one {# attempt of an earlier publication is not listed.} other {# attempts of earlier publications are not listed.}}',
          empty: 'No attempts match this filter.',
          attempt: 'Student · attempt',
          attemptOf: 'attempt {number} · {code}',
          completedAt: 'Completed',
          answers: 'Answers',
          overall: 'Overall',
          competences: 'Competences',
          rating: 'Quality',
          determined: 'determined',
          notDetermined: 'not determined',
          ratings: {
            GOOD: 'Good',
            CHECK: 'Check',
            UNRELIABLE: 'Unreliable',
            NOT_AVAILABLE: 'Not available',
          },
          reasons: {
            PRECISION_MEDIUM:
              'Overall level not determined; likely range spans {value} levels',
            PRECISION_WIDE:
              'Overall level not determined; likely range is wide ({value} levels)',
            PERSON_FIT:
              '{node}: answers are inconsistent with one level (lz {value})',
            TARGETING:
              '{node}: {value}% of the questions were more than 3 levels from the estimate',
            EDGE_CLAMP: '{node}: estimate at the end of the scale',
            EDGE_UNMEASURED: '{node}: estimate in levels without items',
            COVERAGE_LOW: '{node}: only {value} answers',
          },
          review: {
            column: 'Your review',
            none: 'not reviewed',
            title: 'Your review',
            verdict: 'Is the result what you expected?',
            chooseVerdict: 'Choose…',
            verdicts: {
              AS_EXPECTED: 'As expected',
              TOO_HIGH: 'Too high',
              TOO_LOW: 'Too low',
              UNSURE: 'Unsure',
            },
            expectedOverall: 'Expected overall level (result: {level})',
            expectedCompetence: 'Expected level {competence} (result: {level})',
            noLevel: 'Not specified',
            comment: 'Comment',
            save: 'Save review',
            saved: 'Saved',
          },
          detailTitle: 'Student {code} · attempt {number}',
          node: 'Competence',
          finalResult: 'Final result',
          range: 'Likely range',
          status: 'Status',
          coverage: {
            COVERED: 'covered',
            OUT_OF_RANGE: 'not tested – outside the range',
            SAMPLED_PENDING: 'not tested yet',
            NOT_SAMPLED: 'not sampled',
            NOT_TESTED: 'not tested',
          },
          competence: 'Competence › subcompetence',
          element: 'Element',
          itemLevel: 'Item level',
          result: 'Result',
          correct: 'correct',
          incorrect: 'incorrect',
          phase: 'Phase',
          phases: {
            COVERAGE: 'Coverage',
            PRECISION: 'Precision',
          },
          thetaBefore: 'Before (level, θ ± SE)',
          distanceBefore: 'Item vs. level',
          thetaAfter: 'After (level, range, θ ± SE)',
          answersHelp:
            'Before/after: the competence estimate the calculation service used to choose the question and the one it computed after the answer. Item vs. level: item level minus the level before the answer (highlighted when more than 3 levels apart). Phase is derived: coverage while the subcompetence had fewer than its minimum answers, otherwise precision.',
        },
        distributionBarLabel:
          '{level}: {count} {count, plural, one {attempt} other {attempts}}',
      },
    },
    courseList: {
      deletionErrors: {
        retainedAdaptiveHistory:
          'This course contains retained adaptive-learning history and cannot be deleted. Archive the course instead.',
        generic:
          'The course could not be deleted. Please try again or contact support.',
      },
    },
    resources: {
      competenceTrees: 'Competence trees',
    },
    competenceTree: {
      overviewRoots: 'Main competences',
      overviewChildren: 'Subcompetences',
      overviewElements: 'Elements',
      overviewWeightHint: 'Contribution to the overall result',
      numberField: {
        required: 'Enter a value.',
        invalid: 'Enter a valid number.',
        min: 'Enter a value of at least {min}.',
        max: 'Enter a value of at most {max}.',
      },
      guidance: {
        missingSubcompetence:
          '“{name}” needs a subcompetence. Add at least one skill beneath it, or remove this competence if you do not need it.',
        missingEnabledSubcompetence:
          '“{name}” has no active subcompetence. Enable at least one skill beneath it.',
        missingCoverage:
          'Choose at least one level to assess for “{name}” in Tree settings.',
        missingNodeName: 'Give this competence or subcompetence a name.',
        nodeTooDeep:
          '“{name}” is nested too deeply. Move it higher in the hierarchy or increase the permitted depth in Tree settings.',
        invalidWeight:
          'Set a weight greater than zero for “{name}” in the selected competence.',
        missingTreeName: 'Enter an internal name for this tree in Structure.',
        missingDisplayName: 'Enter the name learners should see in Structure.',
        invalidDepth:
          'Choose a maximum hierarchy depth between 1 and 5 in Tree settings.',
        missingRoot: 'Add at least one competence in Structure.',
        missingLevels: 'Add at least two level labels under Questions.',
        fewLevels:
          'Consider using at least three levels to distinguish learner abilities more clearly.',
        missingLevelName:
          'Give every level a name under Questions → Level labels.',
        duplicateLevelName:
          '“{name}” is used for more than one level. Give each level a different name.',
        invalidAssignment:
          'Assign “{name}” to a subcompetence with no further subcompetences beneath it.',
        additionalLeafOtherRoot:
          '“{name}” can only also count for subcompetences of the same competence as its main subcompetence. Remove the others under “Also counts for”.',
        missingAssignmentLevel: 'Choose an expected level for “{name}”.',
        assignmentCoverage:
          'Enable the level used by “{name}” for its subcompetence in Tree settings.',
        invalidCoverageTarget:
          'Set the target number of questions to at least 1 for this level.',
        other:
          'Review this setting before saving. The details below explain what needs attention.',
        unnamed: 'Unnamed competence',
        technicalDetails: 'Show validation details',
        editCompetence: 'Edit competence',
        editLevels: 'Edit levels',
        editSettings: 'Open tree settings',
        editQuestions: 'Edit questions',
        editStructure: 'Edit structure',
      },
      stepStructure: 'Structure',
      stepQuestions: 'Questions',
      stepReview: 'Review',
      setupSteps: 'Competence tree setup',
      wizardDraftHint: 'Save your progress as a draft on this device.',
      backToSetup: 'Back to tree',
      advancedSettings: 'Advanced coverage and calibration',
      quizDefaults: 'Quiz defaults',
      quizDefaultsHint:
        'Used when creating a new adaptive quiz with this tree. Each quiz can override these limits. Existing quizzes keep their saved settings.',
      defaultMaxQuestions: 'Maximum questions',
      enableTimeLimit: 'Set a time limit',
      defaultMaxMinutes: 'Maximum duration (minutes)',
      timeLimitHint:
        'The time limit starts with the first question and continues while the quiz is paused or closed.',
      treeSettings: 'Tree settings',
      levelLabels: 'Level labels',
      continueQuestions: 'Continue to questions',
      continueReview: 'Continue to review',
      reviewTitle: 'Review your competence tree',
      reviewHint:
        'Check the structure and question assignments before saving. Saving a tree does not publish a quiz.',
      reviewMissingNames:
        'Add an internal name and display name in Structure before saving.',
      reviewUnmapped:
        'Choose a subcompetence and expected level for every question before saving.',
      reviewStructureCount:
        '{roots, plural, one {# competence} other {# competences}} · {leaves, plural, one {# leaf subcompetence} other {# leaf subcompetences}}',
      reviewQuestionCount:
        '{count, plural, =0 {No questions added yet. You can save the structure and add questions later.} one {# question added} other {# questions added}}',
      editStructure: 'Edit structure',
      editQuestions: 'Edit questions',
      settingsHint:
        'Set defaults for new quizzes, level labels, and advanced model settings. Save the tree to apply your changes.',
      scaleAfterSave:
        'Scale and calibration tools become available after saving the tree.',
      optionalDescription: 'Description (optional)',
      nodeOptions: 'Competence details',

      restoreDraftPrompt:
        'Replace your current edits with the saved browser draft?',
      tagFilter: 'Tag',
      allTags: 'All tags',
      sortElements: 'Sort elements',
      sortName: 'Name (A–Z)',
      sortModified: 'Recently modified',
      draftDescription:
        'Save an unfinished draft in this browser, even before all required fields are complete. Use “Save” to store a validated tree on the server. Questions and calibration can be completed later; neither action publishes a quiz.',
      draftSaved:
        'Draft saved in this browser for your account. It is not yet saved to the server.',
      draftAvailable:
        'An unfinished draft is available in this browser. Restoring it replaces the current editor contents.',
      restoreDraft: 'Restore draft',
      localDraftError:
        'The browser could not save this draft. Keep this page open or save a valid tree to the server.',
      draft: 'Draft',
      saveDraft: 'Save draft',
      advancedTitle: 'Advanced: level scale and question calibration',
      advancedDescription:
        'Levels describe what learners can do. Calibration places questions on the same difficulty scale so the adaptive quiz can choose suitable questions and estimate a level. The item-bank map helps specialists check gaps and question coverage; it is not needed to assign existing library elements.',
      previewElement: 'Preview {name}',
      previewError: 'The element preview could not be loaded.',
      retryPreview: 'Try again',
      chooseSubcompetence: 'Choose subcompetence…',
      chooseLevel: 'Choose level…',
      competenceGroup: 'group',
      assignElementLeaf: 'Subcompetence for {name}',
      assignElementLevel: 'Expected level for {name}',
      alsoCountsFor: 'Also counts for',
      alsoCountsForSummary:
        '{count, plural, =0 {no other subcompetence} one {# other subcompetence} other {# other subcompetences}}',
      alsoCountsForLabel: 'Other subcompetences {name} also counts for',
      alsoCountsForHelp:
        'The element is still asked at most once per attempt. Its answer counts once for its subcompetence and for each selected subcompetence of the same competence.',
      alsoCountsForOtherCompetence:
        'Other competence: remove this subcompetence before saving.',
      unmappedElements:
        'Choose a subcompetence and an expected level for every element before saving the tree. You can save an unfinished draft on this device. Elements belong to the lowest subcompetence; add a subcompetence beneath a new competence to assign elements to it.',
      batchLimit:
        'A tree supports up to 10,000 assignments. Narrow the filters or select a smaller batch.',
      bulkDescription:
        'Filter ready questions with sample solutions, select a page or all matches, and assign the batch to a subcompetence and level. Existing assignments are kept. Changing a filter clears the selection. Save the tree to apply your changes.',
      selectPage: 'Select this page',
      selectMatching: 'Select all matching elements',
      clearSelection: 'Clear selection',
      selectedCount: '{count} selected',
      addSelected: 'Add selected elements',
      batchAdded:
        '{count} elements added. Save the tree to keep these assignments.',
      browseElements: 'Add existing elements',
      searchElements: 'Search elements by name or content',
      allTypes: 'All question types',
      selectLeaf: 'Assign to subcompetence',
      selectLevel: 'Expected level',
      addElement: 'Add to tree',
      assigned: 'Added to tree',
      pickerDescription:
        'Preview ready library questions and add them to this tree. Then choose a subcompetence and expected level in each added row.',
      loadElementsError: 'The element library could not be loaded.',
      noElements: 'No matching elements. Adjust your search or filters.',
      assignmentSearch: 'Search tree elements',
      sortBy: 'Sort by',
      sortOptions: {
        default: 'Default order',
        nameAsc: 'Name (A–Z)',
        nameDesc: 'Name (Z–A)',
      },
      allLevels: 'All levels',
      allCompetences: 'All subcompetences',
      libraryDescription:
        'Create and manage reusable competence trees for adaptive practice quizzes.',
      create: 'Create competence tree',
      searchLabel: 'Search competence trees',
      searchPlaceholder: 'Search competence trees...',
      loadMore: 'Load more',
      moreCourseLinks: '+{count} more',
      ownershipFilter: 'Filter by ownership',
      filterOwned: 'Owned',
      filterLinked: 'Linked',
      filterAll: 'All',
      allCourses: 'All courses',
      showArchived: 'Show archived',
      tree: 'Competence tree',
      linkedCourses: 'Linked courses',
      structure: 'Structure',
      usage: 'Usage',
      actions: 'Actions',
      owned: 'Owned',
      linkedReadOnly: 'Linked, read-only',
      archived: 'Archived',
      noLinkedCourses: 'No linked courses',
      levelCount: '{count} {count, plural, one {level} other {levels}}',
      nodeCount: '{count} {count, plural, one {node} other {nodes}}',
      assignmentCount:
        '{count} {count, plural, one {assignment} other {assignments}}',
      draftUsage: 'Draft quizzes: {count}',
      publishedUsage: 'Published quizzes: {count}',
      structurallyLocked: 'Structure locked',
      open: 'Open',
      duplicate: 'Duplicate',
      saveBeforeDuplicate: 'Save or discard your changes before duplicating.',
      leaveUnsavedTitle: 'Discard unsaved changes?',
      leaveUnsavedDescription:
        'Your changes to this competence tree have not been saved.',
      leaveUnsavedAction: 'Discard changes',
      manageLinks: 'Manage course links',
      archive: 'Archive',
      restore: 'Restore',
      emptyLibrary: 'No competence trees match the current filters.',
      archiveTitle: 'Archive competence tree?',
      archiveWarning:
        'Archive "{tree}"? It remains available in existing quizzes but cannot be selected for new mappings or quizzes.',
      actionError: 'The competence tree action could not be completed.',
      newTitle: 'Create competence tree',
      editTitle: 'Edit competence tree',
      backToLibrary: 'Back to competence trees',
      save: 'Save competence tree',
      saveError: 'The competence tree could not be saved.',
      treeNotFound: 'The competence tree could not be found.',
      readOnlyNotice:
        'This tree belongs to another owner. You can inspect and duplicate it, but only the owner can edit it.',
      lockedNotice:
        'This tree is used by an adaptive quiz. Its metadata and level colors can still be edited; duplicate the tree to change levels, hierarchy, coverage, or assignments.',
      defaultLevelLow: 'Low',
      defaultLevelMedium: 'Medium',
      defaultLevelHigh: 'High',
      defaultRoot: 'Competence 1',
      defaultLeaf: 'Subcompetence 1',
      metadataTitle: 'Name your tree',
      metadataDescription:
        'Use an internal name for your library and a display name for learners.',
      internalName: 'Internal name',
      displayName: 'Display name',
      description: 'Description',
      modelSettings: 'Model settings',
      structureSettings: 'Structure settings',
      maxDepth: 'Maximum hierarchy depth',
      thetaMin: 'Minimum theta',
      thetaMax: 'Maximum theta',
      defaultDiscrimination: 'Default discrimination (a)',
      mappingRule: 'Level mapping',
      mappingNearest: 'Nearest level anchor',
      mappingMastery: 'Highest mastered level',
      levelsTitle: 'Levels',
      levelsDescription:
        'Define ordered level labels. Cut scores and expected item positions are versioned in the competence scale below.',
      addLevel: 'Add level',
      newLevel: 'New level',
      levelLabel: 'Label',
      theta: 'Anchor (b)',
      band: 'Level band',
      moveUp: 'Move up',
      moveDown: 'Move down',
      deleteLevel: 'Delete level',
      levelColor: 'Color',
      levelColorPicker: 'Color for level {label}',
      levelColorHex: 'Hex color for level {label}',
      levelColorDefault: 'Default',
      levelColorCustom: 'Custom',
      levelColorReset: 'Reset to default',
      levelColorResetAll: 'Reset all colors',
      levelColorInvalid: 'Enter a color as #RRGGBB.',
      levelColorLowContrast:
        'Low contrast: the estimate marker may be hard to see on this color. Choose a lighter color.',
      levelColorsDescription:
        'Colors are only used to display results. Unset levels use the default palette (blue from light to dark, gray for an unprefixed lowest level). Colors can be changed at any time, also after the tree is used in a quiz.',
      levelColorPreview: 'Preview of the level colors in result views',
      levelGroup: 'Abstract level',
      levelGroupNone: 'none',
      levelGroupsSuggest: 'Suggest abstract levels',
      levelGroupsDescription:
        'Abstract levels group consecutive levels, for example B1.1, B1.2 and B1.3 into B1. Results then also show the abstract level, and mastery can be shown for it. Leave a level empty if it belongs to no abstract level. Abstract levels can be changed at any time; quizzes use them from their next publication.',
      levelGroupsNotContiguous:
        'The levels of an abstract level must follow each other. Rename one of the groups or reorder the levels.',
      levelGroupsTooLong: 'Abstract level names have at most 100 characters.',
      assignmentsAffectedTitle: 'Assignments will change',
      levelReorderWarning:
        'Reordering levels changes their difficulty anchors and can affect existing assignments. Continue?',
      levelDeleteWarning:
        'Deleting this level also removes its coverage cells and assignments. Continue?',
      hierarchyTitle: 'Competence hierarchy',
      hierarchyDescription:
        'Create root competences and nested subcompetences. Only leaf subcompetences can receive element assignments.',
      selectedNode: 'Selected node',
      addRootCompetence: 'Add root competence',
      addSubcompetence: 'Add subcompetence',
      addSubcompetenceTo: 'Add a subcompetence to {name}',
      addChild: 'Add child',
      maxDepthReached: 'Maximum hierarchy depth reached',
      duplicateBranch: 'Duplicate branch',
      deleteBranch: 'Delete branch',
      nodeName: 'Node name',
      parent: 'Parent node',
      rootNode: 'Root competence',
      nodeDescription: 'Node description',
      nodeType: 'Node type',
      competence: 'Competence',
      subcompetence: 'Subcompetence',
      depth: 'Depth',
      rootWeight: 'Root weight',
      normalizedWeight: 'Normalized: {percentage}%',
      noNodeSelected: 'Select a node to edit its details.',
      expandNode: 'Expand node',
      collapseNode: 'Collapse node',
      newCompetence: 'New competence',
      newSubcompetence: 'New subcompetence',
      deleteBranchTitle: 'Delete hierarchy branch?',
      deleteBranchWarning:
        'Deleting this branch removes its mappings for {assignments, plural, one {# element} other {# elements}}. Mappings outside this branch are kept. Continue?',
      coverageTitle: 'Coverage targets',
      contentBlueprintTitle: 'Content blueprint',
      coverageDescription:
        'Plan the required content for every leaf and level. This blueprint does not indicate calibration readiness; select a cell to filter assignments below.',
      searchLeaves: 'Search leaves...',
      allRoots: 'All root competences',
      leaf: 'Leaf subcompetence',
      coverageDisabled: 'Disabled',
      coverageReady: 'Ready',
      coverageMissing: 'Incomplete',
      coverageTargetLabel: 'Target items for {leaf} at {level}',
      coverageEnabledLabel: 'Enable {leaf} at {level}',
      coverageFilterLabel: 'Show assignments for {leaf} at {level}',
      coverageAssignmentCount: '{count} of {target} enabled',
      noMatchingLeaves: 'No leaves match the current filters.',
      coverageBulk: {
        title: 'Bulk actions',
        scope:
          'Applies to the {leaves, plural, one {# subcompetence} other {# subcompetences}} shown ({scope}).',
        scopeWithSearch: '{root}, matching “{search}”',
        actionWithCount: '{label} ({count})',
        switchOffEmpty: 'Switch off empty cells',
        switchOffBelow: 'Switch off cells below {minimum}',
        switchOnAll: 'Switch on all cells',
        minimumLabel: 'Minimum',
        minimumInvalid: 'Enter a whole number from 1 to 1000.',
        confirmOffTitle: 'Switch off cells?',
        confirmOnTitle: 'Switch on cells?',
        confirmOffMessage:
          '{cells, plural, one {# enabled cell} other {# enabled cells}} will be switched off ({scope}).',
        confirmOnMessage:
          '{cells, plural, one {# disabled cell} other {# disabled cells}} will be switched on ({scope}).',
        assignmentsDisabled:
          '{count, plural, one {# element mapped to these cells is} other {# elements mapped to these cells are}} disabled as well.',
        linksRemoved:
          '{count, plural, one {# element no longer also counts} other {# elements no longer also count}} for a switched-off cell.',
        leavesSkipped:
          '{count, plural, one {# subcompetence is} other {# subcompetences are}} left unchanged because no level would remain switched on.',
        saveHint: 'Save the competence tree to store the changes.',
        confirm: 'Apply',
      },
      itemParameters: {
        title: 'Item parameters',
        difficulty: 'Estimated difficulty (b)',
        difficultySource: 'Derived from level: {level}',
        missingLevel: 'Assign a level to calculate difficulty.',
        guessing: 'Assumed guessing probability (c)',
        guessingSource: 'Derived from the question type and answer options.',
        note: 'Read-only authoring assumptions, not calibrated estimates. Published quizzes keep their saved parameters.',
      },
      structureOverview: 'Overview',
      assignedElements: 'Assigned elements',
      assignmentInactive: 'Inactive',
      assignFromLibrary:
        'Review the current assignments here. Add batches above, or manage individual mappings in the element library.',
      openElementLibrary: 'Open element library',
      overallWeight: 'Overall weight',
      weightExplanation:
        'Main competence weights determine their contribution to the overall result. Subcompetences provide evidence within their main competence.',
      assignmentsTitle: 'Element assignments',
      assignmentsDescription:
        'Choose existing library elements below and assign them to a subcompetence and level. Changes are stored when you save the tree.',
      createElement: 'Create element',
      clearCoverageFilter: 'Clear cell filter',
      assignmentFilter: 'Showing assignments for {leaf} at {level}.',
      element: 'Element',
      elementType: 'Type',
      level: 'Level',
      expectedDifficulty: 'Expected item difficulty',
      discriminationParameter: 'Discrimination (a)',
      difficultyParameter: 'Difficulty (b)',
      guessingParameter: 'Guessing (c)',
      enabled: 'Enabled',
      assignmentEnabledLabel: 'Use {element} in this competence tree',
      percentInput: 'Percent input',
      yes: 'Yes',
      no: 'No',
      removeAssignment: 'Remove assignment',
      noAssignments: 'This competence tree has no element assignments.',
      noFilteredAssignments:
        'No assignments match the selected leaf and level.',
      scale: {
        title: 'Competence scale',
        description:
          'Manage immutable level boundaries, standard-setting evidence, and the active scale used by calibrated adaptive quizzes.',
        createDraft: 'Create scale draft',
        draftTitle: 'New scale draft',
        draftDescription:
          'Set explicit level boundaries and expected item positions. After creation, submit an evidence artifact for independent review.',
        priorMean: 'Population prior mean',
        priorStandardDeviation: 'Population prior standard deviation',
        rangeStart: 'Scale range start',
        rangeEnd: 'Scale range end',
        gridStep: 'Estimation step',
        lowerBound: 'Lower boundary',
        openLowerBound: 'Open',
        version: 'Version',
        versionLabel: 'Version {version} - {status}',
        versionNumber: 'Version {version}',
        active: 'Active scale',
        noActive: 'No active scale',
        emptyState:
          'No scale exists yet. Create a draft from the current level labels.',
        readOnly:
          'This linked tree is read-only. Its active scale and readiness facts are shown below.',
        readinessSummary: 'Calibration readiness',
        activeScaleVersion: 'Active scale version',
        enabledAssignments: 'Enabled assignments',
        calibratedAssignments: 'Calibrated assignments',
        blockingAssignments: 'Assignments needing calibration',
        readinessStatus: {
          NO_ACTIVE_SCALE: 'The tree has no active scale.',
          CALIBRATION_INCOMPLETE:
            'The active scale still has assignments that need an approved exact-version calibration.',
          CALIBRATED_BANK:
            'Every enabled assignment has an approved exact-version calibration on the active scale.',
        },
        empty: 'The scale operation returned no data.',
        created: 'The scale draft was created.',
        activated: 'The approved scale is now active.',
        loadFailed: 'The scale and calibration data could not be loaded.',
        standardSetting: 'Standard-setting evidence',
        standardSettingDescription:
          'Upload the strict JSON evidence artifact and submit this draft for independent review.',
        submitForReview: 'Submit evidence for review',
        reviewSubmitted: 'The scale was submitted for independent review.',
        activate: 'Activate approved scale',
        standardSettingStatus: 'Standard setting approved',
        empiricalValidationStatus: 'Empirical holdout approved',
        scaleLinkStatus: 'Scale link approved',
        status: {
          DRAFT: 'Draft',
          IN_REVIEW: 'In review',
          APPROVED: 'Approved',
          ACTIVE: 'Active',
          REJECTED: 'Rejected',
          SUPERSEDED: 'Superseded',
        },
      },
      calibration: {
        title: 'Calibration',
        status: {
          PROVISIONAL: 'Provisional',
          PILOT: 'Pilot',
          CALIBRATED: 'Calibrated',
          FLAGGED: 'Flagged',
          RETIRED: 'Retired',
          MISSING: 'Missing',
        },
        importTitle: 'Import calibrations',
        importDescription:
          'Upload a strict calibration artifact. Invalid, stale, or incompatible records are rejected by the server.',
        import: 'Import artifact',
        imported:
          '{count, plural, one {# calibration was imported.} other {# calibrations were imported.}}',
        invalidJson: 'Select a valid JSON artifact.',
        exportTitle: 'Export calibration data',
        exportDescription:
          'Request a short-lived, privacy-controlled dataset for offline calibration.',
        datasetVersion: 'Dataset version',
        export: 'Request export',
        exportQueued: 'The calibration export was queued.',
        exportStatus: 'Export status: {status}',
        download: 'Download export',
      },
      itemBank: {
        title: 'Calibrated item-bank map',
        description:
          'Inspect item coverage across the active scale. The shaded area represents available test information; item symbols distinguish element types.',
        axis: 'Item difficulty scale',
        missingCut:
          'No calibrated item is close to the boundary for "{level}".',
        tableCaption:
          'Accessible item-bank list with expected difficulty and calibration status.',
        search: 'Search item bank',
        empty: 'No elements are assigned to this competence tree.',
        positionSource: {
          CALIBRATED: '(calibrated)',
          EXPECTED: '(expected)',
        },
      },
      validationTitle: 'Validation',
      validationDescription:
        'Check whether the tree is ready to save. Any changes needed are listed below.',
      validate: 'Validate tree',
      validationNotRun: 'Validation has not been run yet.',
      validationValid: 'The competence tree is valid.',
      validationErrors:
        '{count, plural, one {# thing to fix before saving} other {# things to fix before saving}}',
      validationWarnings:
        '{count} {count, plural, one {warning} other {warnings}}',
      validationRequestError: 'The competence tree could not be validated.',
      jumpToSection: 'Go to section',
      courseLinksTitle: 'Course links for {tree}',
      courseLinksDescription:
        'Linked courses can use this tree in adaptive practice quizzes. Linking does not transfer ownership.',
      courseLinkError: 'The course link could not be updated.',
      inactiveCourse: 'Inactive course',
      courseWriteRequired:
        'Editing permission is required to change this link.',
      courseLinkSwitchLabel: 'Link {course} to this competence tree',
      linked: 'Linked',
      notLinked: 'Not linked',
      updating: 'Updating...',
      noActiveCourses: 'No courses are available to link.',
      close: 'Close',
      confirm: 'Confirm',
      cancel: 'Cancel',
    },
  },
}

export default messages
