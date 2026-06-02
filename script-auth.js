const SUPABASE_URL = 'https://mogrgztiqjlvbjngukgo.supabase.co';
const SUPABASE_KEY = 'sb_publishable_l0-bhEb9TxbspgB_BbIRhQ_kPyvEeCg';
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let isLogin = true;

// Removido o checkUser daqui, pois em telas de login/cadastro 
// o usuário geralmente ainda não está logado.

function toggleAuthMode() {
    isLogin = !isLogin;
    const authTitle = document.getElementById('auth-title');
    const authBtn = document.getElementById('auth-btn');
    const toggleLink = document.getElementById('toggle-link');
    const nameContainer = document.getElementById('name-container');
    
    if (isLogin) {
        authTitle.innerText = 'Entrar na Comunidade';
        authBtn.innerText = 'Entrar';
        toggleLink.innerText = 'Não tem conta? Cadastre-se';
        if(nameContainer) nameContainer.style.display = 'none';
    } else {
        authTitle.innerText = 'Criar Nova Conta';
        authBtn.innerText = 'Cadastrar';
        toggleLink.innerText = 'Já tem conta? Faça Login';
        if(nameContainer) nameContainer.style.display = 'block';
    }
}

async function handleAuth() {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const nameField = document.getElementById('full-name');
    const fullName = nameField ? nameField.value : '';

    if (!email || !password || (!isLogin && !fullName)) {
        alert("Por favor, preencha todos os campos.");
        return;
    }

    const btn = document.getElementById('auth-btn');
    btn.disabled = true;
    btn.innerText = "Processando...";

    if (isLogin) {
        const { data, error } = await _supabase.auth.signInWithPassword({
            email: email,
            password: password,
        });

        if (error) {
            alert("Erro no login: " + error.message);
            btn.disabled = false;
            btn.innerText = "Entrar";
        } else {
            window.location.href = 'index.html';
        }
    } else {
        const { data, error } = await _supabase.auth.signUp({
            email: email,
            password: password,
            options: {
                data: { full_name: fullName } // Envia o nome para a Trigger
            }
        });

        if (error) {
            alert("Erro no cadastro: " + error.message);
            btn.disabled = false;
            btn.innerText = "Cadastrar";
        } else {
            alert("Cadastro realizado! Faça login agora.");
            location.reload(); 
        }
    }
}  

// Atualize também a função de alternar para mostrar/esconder o campo de nome
function toggleAuthMode() {
    isLogin = !isLogin;
    const authTitle = document.getElementById('auth-title');
    const authBtn = document.getElementById('auth-btn');
    const toggleLink = document.getElementById('toggle-link');
    const nameContainer = document.getElementById('name-container'); // Container do input de nome
    
    if (isLogin) {
        authTitle.innerText = 'Entrar na Comunidade';
        authBtn.innerText = 'Entrar';
        toggleLink.innerText = 'Não tem conta? Cadastre-se';
        if(nameContainer) nameContainer.style.display = 'none';
    } else {
        authTitle.innerText = 'Criar Nova Conta';
        authBtn.innerText = 'Cadastrar';
        toggleLink.innerText = 'Já tem conta? Faça Login';
        if(nameContainer) nameContainer.style.display = 'block';
    }
    
    document.getElementById('email').value = '';
    document.getElementById('password').value = '';
}