const togglePassword = document.getElementById('show-password');
const passwordInput = document.getElementById('password');

togglePassword.addEventListener('click', () => {
    passwordInput.type = passwordInput.type == 'password' ? 'text' : 'password';
    togglePassword.src = passwordInput.type == 'password' ? '../content/icons/show.png' : '../content/icons/hide.png';
});

async function login() {
    try {
        const password = document.getElementById('password').value;
        const email = document.getElementById('email').value;
        const remember = document.getElementById('remember').checked;
    
        await axios.post('https://conformuf.com/api/auth/login', {
            email: email,
            password: password,
            remember: remember
        });

        window.location.href = '/dashboard';
    } catch (err) {
        const errorLabel = document.getElementById('error-message');
        errorLabel.style.display = "block";
        errorLabel.textContent = err.response.data.errors[0].message;
    }
}