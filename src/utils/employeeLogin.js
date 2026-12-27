/** Name, email, mobile, role and branches of an employee: from the login, or as typed while pending. */
export const employeeLogin = (employee) => employee?.user || employee?.pending_details || {};
