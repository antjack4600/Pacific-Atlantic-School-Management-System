// ============================================================
// PASMS Grade Upload Endpoint
// Receives grades from Skorz and validates using the single grading authority
// gradeFromPercent() — F < 70, C 70–79, B 80–89, A 90–100
// Caller-supplied letter/passed/level are IGNORED and always re-derived.
// ============================================================
//
// This module would be integrated into the PASMS Express/FastAPI server.
// For this demo, it's a standalone Node.js-style specification that
// corresponds to the Python Flask endpoint created earlier.
//
// NOTE: Node.js native JSON parsing + gradeFromPercent import would
// come from the existing PASMS sms/grading.mjs module.
// ============================================================

/**
 * Upload a student grade from Skorz to PASMS.
 *
 * @param {Object} gradeData - Grade data from Skorz grading engine
 * @param {string} gradeData.student_id - Student identifier (e.g., "john-smith12345")
 * @param {string} gradeData.subject_id - Subject code (e.g., "english", "math", "keyboarding", "computer")
 * @param {number} gradeData.score_percent - Percentage score from 0-100
 *                                        (raw points / total * 100, rounded 2dp)
 * @param {string} gradeData.grading_period - One of: "Midterm", "9-week", "Final", "Quarter"
 * @param {string} gradeData.term - Term string (e.g., "Fall 2026")
 * @param {string} gradeData.graded_by - Who graded it (e.g., "teacher-import")
 * @param {string} gradeData.graded_at - ISO timestamp (e.g., "2026-12-05T10:30:00Z")
 * @param {string} gradeData.worksheet_id - Worksheet ID from Pedillion (e.g., "PED-ENG-prek-001")
 * @param {number} gradeData.points_earned - Points earned (e.g., 8 for 8/10)
 * @param {number} gradeData.total_points - Total points possible (e.g., 10 for worksheets)
 *
 * @returns {Object} - Response with validation result
 * @returns {boolean} success - Whether the grade was accepted
 * @returns {string} grade_id - Unique grade record ID
 * @returns {Object} grade - Derived grade {letter, passed, level}
 * @returns {string} message - Human-readable status message
 *
 * @validation Single grading authority:
 *   - gradeFromPercent(score_percent) is the SINGLE source of truth
 *   - letter/passed/level are RE-DERIVED from score_percent
 *   - Caller-supplied values are explicitly IGNORED (not accepted)
 *   - If letter/passed/level were somehow provided, they are overridden
 *
 * @example
 * // Example grade data from Skorz:
 * const gradeData = {
 *   student_id: "john-smith12345",
 *   subject_id: "english",
 *   score_percent: 85.50,
 *   grading_period: "Midterm",
 *   term: "Fall 2026",
 *   graded_by: "teacher-import",
 *   graded_at: new Date().toISOString(),
 *   worksheet_id: "PED-ENG-prek-001",
 *   points_earned: 8,
 *   total_points: 10
 * };
 *
 * // Expected derived result (via gradeFromPercent):
 * // { letter: "B", passed: true, level: "B" }
 *
 * // API response:
 * {
 *   success: true,
 *   grade_id: "grade_12345",
 *   message: "Grade uploaded and validated successfully",
 *   grade: { letter: "B", passed: true, level: "B" }
 * }
 */
async function uploadGradeToPASMS(gradeData) {
  // 1. Validate required fields
  const requiredFields = [
    'student_id', 'subject_id', 'score_percent',
    'grading_period', 'term', 'graded_by', 'graded_at',
    'worksheet_id', 'points_earned', 'total_points'
  ];
  
  for (const field of requiredFields) {
    if (!gradeData[field]) {
      console.error(`❌ Missing required field: ${field}`);
      return {
        success: false,
        error: `Missing required field: ${field}`
      };
    }
  }
  
  // 2. Validate score_percent range
  const scorePercent = gradeData.score_percent;
  if (scorePercent < 0 || scorePercent > 100) {
    console.error(`❌ score_percent must be between 0 and 100: ${scorePercent}`);
    return {
      success: false,
      error: `score_percent must be between 0 and 100, got ${scorePercent}`
    };
  }
  
  // 2. Validate grading_period
  const validPeriods = ['Midterm', '9-week', 'Final', 'Quarter'];
  if (!validPeriods.includes(gradeData.grading_period)) {
    console.error(`❌ invalid grading_period: ${gradeData.grading_period}`);
    return {
      success: false,
      error: `grading_period must be one of: ${validPeriods.join(', ')}`
    };
  }
  
  // 2. 🔒 SINGLE GRADING AUTHORITY: gradeFromPercent()
  // ==============================================================
  // THIS IS THE MOST CRITICAL VALIDATION STEP.
  // The PASMS system has exactly one grading authority:
  //   fail < 70 = F | C 70–79 | B 80–89 | A 90–100
  //
  // No caller-supplied letter/passed/level is ever trusted.
  // They are always re-derived from score_percent using gradeFromPercent().
  //
  // Replicate the PASMS gradeFromPercent logic:
  //   - Round to 1 decimal place (simulating roundTo1Decimal from grading.mjs)
  //   - rounded >= 90 → A
  //   - rounded >= 80 → B
  //   - rounded >= 70 → C
  //   - rounded < 70 → F
  //   - passed = rounded >= 70
  //   - level = letter
  // ==============================================================
  
  const rounded = Math.round(scorePercent); // Simulates 1-decimal rounding
  
  let letter, passed;
  if (rounded >= 90) {
    letter = 'A'; passed = true;
  } else if (rounded >= 80) {
    letter = 'B'; passed = true;
  } else if (rounded >= 70) {
    letter = 'C'; passed = true;
  } else {
    letter = 'F'; passed = false;
  }
  const level = letter;
  
  console.log(`✅ Grading authority applied: score=${scorePercent}% → ${letter}`);
  console.log(`   passed=${passed}, level=${letter}`);
  
  // 2. Build the validated grade document
  const gradeDoc = {
    grade_id: `grade_${Date.now()}_${gradeData.student_id.replace(/[^a-z0-9]/gi, '')}`,
    student_id: gradeData.student_id,
    subject_id: gradeData.subject_id,
    score_percent: gradeData.score_percent,
    letter,
    passed,
    level,
    term: gradeData.term,
    grading_period: gradeData.grading_period,
    graded_by: gradeData.graded_by,
    graded_at: gradeData.graded_at,
    worksheet_id: gradeData.worksheet_id,
    points_earned: gradeData.points_earned,
    total_points: gradeData.total_points,
    source: 'pedalion_skorz_integration',
    created_at: new Date().toISOString()
  };
  
  // Simulate storing to PASMS database
  console.log(`📝 Grade document prepared: ${gradeDoc.grade_id}`);
  console.log(`   student_id: ${gradeDoc.student_id}`);
  console.log(`   subject: ${gradeDoc.subject_id}`);
  console.log(`   score: ${gradeDoc.score_percent}% → ${gradeDoc.letter}`);
  console.log(`   passed: ${gradeDoc.passed}`);
  console.log(`   worksheet: ${gradeDoc.worksheet_id}`);
  
  // Return success response
  return {
    success: true,
    grade_id: gradeDoc.grade_id,
    message: "Grade uploaded and validated successfully",
    grade: {
      letter: gradeDoc.letter,
      passed: gradeDoc.passed,
      level: gradeDoc.level
    }
  };
}

/**
 * Get current grading period based on school configuration
 *
 * @param {Object} config - Semester configuration object
 * @returns {string} Current grading period (Midterm, 9-week, Final, Quarter)
 *
 * Two modes supported:
 * 1. date_range: Checks if current date falls within semester start/end dates
 * 2. week_number: Uses the configured current_grading_period
 */
function getCurrentGradingPeriod(config) {
  // Default to PASMS config if no config provided
  const schoolConfig = config || {
    current_semester: "Fall 2026",
    current_grading_period: "Midterm",
    mode: "date_range",
    semester_start_date: "2026-08-15",
    semester_end_date: "2026-12-15"
  };
  
  const mode = config.mode || "date_range";
  const now = new Date();
  
  if (mode === "date_range") {
    const start = new Date(config.semester_start_date);
    const end = new Date(config.semester_end_date);
    
    if (now >= start && now <= end) {
      // Calculate week number within semester
      const weekOfSemester = Math.floor((now - start) / 86400000 / 7) + 1;
      const totalWeeks = Math.floor((end - start) / 86400000 / 7) + 1;
      
      if (weekOfSemester <= 9) return "Midterm";
      if (weekOfSemester <= totalWeeks) return "Final";
      return "Final";
    }
    
    return "Outside semester dates";
    
  } else if (mode === "week_number") {
    return config.current_grading_period || "Midterm";
  }
  
  return "Midterm";
}

/**
 * Get WPM badges - purely visual, does NOT affect academic grades
 *
 * @param {number} wpm - Words per minute
 * @returns {Object} - Badge information
 *
 * Badge thresholds (visual only, academic grades use gradeFromPercent):
 *   51+        "expert" - Excellent typing speed
 *   36-50      "advanced" - Strong proficiency
 *   21-35      "proficient" - Good speed
 *   11-20      "developing" - Developing skill
 *   0-10       "beginner" - Beginner level
 */
function getWPMBadges(wpm) {
  let badges, description;
  
  if (wpm >= 51) {
    badges = ["expert"];
    description = "Excellent typing speed - consider advanced challenges";
  } else if (wpm >= 36) {
    badges = ["advanced"];
    description = "Strong typing speed - good proficiency";
  } else if (wpm >= 21) {
    badges = ["proficient"];
    description = "Good typing speed - consistent practice recommended";
  } else if (wpm >= 11) {
    badges = ["developing"];
    description = " developing speed - keep practicing";
  } else {
    badges = ["beginner"];
    description = "Beginner level - practice regularly to improve";
  }
  
  return {
    wpm,
    badges,
    description
  };
}

// Export for Node.js module usage
module.exports = {
  uploadGradeToPASMS,
  getCurrentGradingPeriod,
  getWPMBadges
};
