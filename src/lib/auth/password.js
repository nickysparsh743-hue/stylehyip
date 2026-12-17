export function getPasswordIssues(password = '') {
    const issues = [];
    if (password.length < 12) issues.push('Use at least 12 characters.');
    if (password.length > 128) issues.push('Use no more than 128 characters.');
    if (!/[a-z]/.test(password)) issues.push('Add a lowercase letter.');
    if (!/[A-Z]/.test(password)) issues.push('Add an uppercase letter.');
    if (!/[0-9]/.test(password)) issues.push('Add a number.');
    return issues;
}

export function isStrongPassword(password = '') {
    return getPasswordIssues(password).length === 0;
}
