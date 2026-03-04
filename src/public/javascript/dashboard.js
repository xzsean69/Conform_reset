function displayImage(input) {
    let reader = new FileReader();
  
    reader.onload = function (e) {
        let profilePicture = document.getElementById('profile-picture');
      
        if (profilePicture) {
            profilePicture.src = e.target.result;
        } else {
            console.error('Profile picture element not found.');
        }
    };
  
    reader.readAsDataURL(input.files[0]);
}

async function createConnection() {
    const name = document.getElementById('name-website').value;
    const url = document.getElementById('url-website').value;

    if (!name || !url) {
        return;
    }

    try {
        const response = await axios.post(`https://conformuf.com/api/v1/users/${user.user_id}/connections`, {
            url: url,
            name: name
        });

        const nameElement = document.createElement("input");
        const urlElement = document.createElement("input");
        nameElement.value = name;
        nameElement.className = `custom input connection ${response.data.connection_id} name`;
        urlElement.value = url;
        urlElement.className = `custom input connection ${response.data.connection_id} url`;

        const buttonElement = document.createElement("button");
        buttonElement.className = `custom button connection ${response.data.connection_id}`;
        buttonElement.onclick = function() {
            removeConnection(response.data.connection_id);
        }
        buttonElement.textContent = "Remove";

        const div = document.querySelector('.connections-list');
        div.appendChild(nameElement);
        div.appendChild(urlElement);
        div.appendChild(buttonElement);

        renderConnections.push({
            name: name,
            url: url,
            connection_id: response.data.connection_id
        });
    } catch (error) {
        console.error(error);
    }
}

async function removeConnection(connection_id) {
    try {
        await axios.delete(`https://conformuf.com/api/v1/users/${user.user_id}/connections/${connection_id}`);

        const elements = document.querySelectorAll(`[class*='connection'][class*='${connection_id}']`);
        for (let i = 0; i < elements.length; i++) {
            elements[i].remove();
        }
    } catch (error) {
        console.error(error);
    }
}

async function updateConnections() {
    try {
        for (const connection of renderConnections) {
            const name = document.querySelector(`[class*='connection ${connection.connection_id} name']`).value;
            const url = document.querySelector(`[class*='connection ${connection.connection_id} url']`).value;

            if (connection.name != name || connection.url != url) {
                await axios.patch(`https://conformuf.com/api/v1/users/${user.user_id}/connections`, {
                    name: name,
                    url: url,
                    connectionId: connection.connection_id
                });

                connection.name = name;
                connection.url = url;
            }
        }

        document.querySelector('#message.connections').textContent = "Connections updated";
    } catch (error) {
        console.error(error);
    }
}

async function signOut() {
    try {
        await axios.post("https://conformuf.com/api/auth/logout");
        location.reload(true);
    } catch (error) {
        console.error(error);
    }
}

async function saveProfile() {
    try {
        const fileInput = document.getElementById('image');
        const file = fileInput.files[0];

        if (file) {
            const formData = new FormData();
            formData.append('profile-picture', file);
            
            await axios.post(`https://conformuf.com/api/v1/users/${user.user_id}/profile-picture`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });
        }

        const name = document.getElementById('name').value;
        const email = document.getElementById('email').value;
        const companyName = document.getElementById('company').value;
        const companyTitle = document.getElementById('title').value;
        const publicPhone = document.getElementById('phone').value;
        const about = document.getElementById('about').value;
        const country = document.getElementById('country').value;
        const city = document.getElementById('city').value;

        const response = await axios.patch(`https://conformuf.com/api/v1/users/${user.user_id}`, {
            name: name,
            email: email,
            company: companyName,
            title: companyTitle,
            phone: publicPhone,
            about: about,
            country: country,
            city: city
        });

        if (response.status == 204) {
            document.querySelector('.modal-container').classList.add('active');
        } else {
            console.error(response);
            document.querySelector('#message.profile').textContent = error.response.data.errors[0].message;
        }
    } catch (error) {
        console.error(error);
        document.querySelector('#message.profile').textContent = error.response.data.errors[0].message;
    }
}

async function setPassword() {
    const oldPassword = document.getElementById('current-password').value;
    const newPassword = document.getElementById('new-password').value;
    const confirmPassword = document.getElementById('confirm-password').value;

    if (!newPassword || !oldPassword || !confirmPassword) {
        document.querySelector('#message.security.password').textContent = "All fields are not provided.";
	    return;
    }

    if (newPassword != confirmPassword) {
        document.querySelector('#message.security.password').textContent = "Passwords do not match.";
        return;
    }

    try {
        await axios.put(`https://conformuf.com/api/auth/password`, {
            password: oldPassword,
            new_password: newPassword
        });

        document.querySelector('#message.security.password').textContent = "Password changed.";
    } catch (error) {
	    console.error(error);
        document.querySelector('#message.security.password').textContent = error.response.data.errors[0].message;
    }	
}

async function setEmail() {
    const newEmail = document.getElementById('new-email').value;
    const password = document.getElementById('password-email').value;

    if (!newEmail || !password) {
        document.querySelector('#message.security.email').textContent = "All fields are not provided.";
	    return;
    }

    try {
        await axios.put(`https://conformuf.com/api/auth/email`, {
            password: password,
            email: newEmail
        });

        document.querySelector('#message.security.email').textContent = "Email changed.";
    } catch (error) {
	    console.error(error);
        document.querySelector('#message.security.email').textContent = error.response.data.errors[0].message;
    }	
}

const closeModal = document.querySelector('.modal-container');

closeModal.addEventListener('click', () => {
    closeModal.classList.remove('active');
});

const toggleButton = document.getElementById('open-panel');
const topPanel = document.querySelector('.top-panel');

toggleButton.addEventListener('click', () => {
    topPanel.classList.toggle('active');
    document.querySelector('#current-view.view').classList.toggle('active');
});

window.addEventListener("scroll", function () {
const topPanelContainer = document.querySelector('.top-panel-container');
    if (window.scrollY > 0) {
        topPanelContainer.classList.add("scrolled");
    } else {
        topPanelContainer.classList.remove("scrolled");
    }
});

function switchPage(page) {
    document.querySelector('.main-panel').childNodes.forEach(e => e.classList.remove('active'));
    document.getElementById(page).classList.add('active');
    topPanel.classList.remove('active');
    document.querySelector('body').scrollTop = 0;
    document.querySelector('#current-view.view').classList.remove('view', 'active');
    document.querySelector(`#current-view.${page}-header`).classList.add('active', 'view');
}