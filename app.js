document.addEventListener('DOMContentLoaded', () => {
    const sipUriInput = document.getElementById('sip-uri');
    const sipPasswordInput = document.getElementById('sip-password');
    const wsServerInput = document.getElementById('ws-server');
    const registerButton = document.getElementById('register');
    const unregisterButton = document.getElementById('unregister');
    const registrationStatus = document.getElementById('registration-status');

    const targetUriInput = document.getElementById('target-uri');
    const callButton = document.getElementById('call');
    const hangupButton = document.getElementById('hangup');
    const remoteAudio = document.getElementById('remote-audio');

    const blfUriInput = document.getElementById('blf-uri');
    const addBlfButton = document.getElementById('add-blf');
    const blfButtons = document.getElementById('blf-buttons');

    const logTextArea = document.getElementById('log');

    let userAgent;
    let inviter;
    let subscriber;

    function log(message) {
        logTextArea.value += message + '\n';
        logTextArea.scrollTop = logTextArea.scrollHeight;
    }

    registerButton.addEventListener('click', () => {
        const sipUri = sipUriInput.value;
        const password = sipPasswordInput.value;
        const wsServer = wsServerInput.value;

        if (!sipUri || !password || !wsServer) {
            log('Please fill in all registration fields.');
            return;
        }

        const uri = SIP.URI.parse(sipUri);
        const userAgentOptions = {
            uri: uri,
            password: password,
            transportOptions: {
                server: wsServer,
                traceSip: true
            },
            log: {
                level: 'debug',
                connector: (level, category, label, content) => {
                    log(`${level} | ${category} | ${label} | ${content}`);
                }
            }
        };

        userAgent = new SIP.UserAgent(userAgentOptions);

        userAgent.start().then(() => {
            registrationStatus.textContent = 'Registered';
            log('User agent started.');
        }).catch(error => {
            registrationStatus.textContent = 'Registration failed';
            log(`Error starting user agent: ${error}`);
        });

        userAgent.on('invite', session => {
            log('Incoming call');
            inviter = session;
            inviter.accept({
                sessionDescriptionHandlerOptions: {
                    constraints: {
                        audio: true,
                        video: false
                    }
                }
            }).then(() => {
                remoteAudio.srcObject = inviter.sessionDescriptionHandler.remoteMediaStream;
                remoteAudio.play();
            });
        });
    });

    unregisterButton.addEventListener('click', () => {
        if (userAgent) {
            userAgent.stop();
            userAgent = null;
            registrationStatus.textContent = 'Unregistered';
            log('User agent stopped.');
        }
    });

    callButton.addEventListener('click', () => {
        const targetUri = targetUriInput.value;
        if (!targetUri) {
            log('Please enter a target SIP URI.');
            return;
        }

        if (userAgent) {
            const target = SIP.URI.parse(targetUri);
            inviter = new SIP.Inviter(userAgent, target);
            inviter.invite({
                sessionDescriptionHandlerOptions: {
                    constraints: {
                        audio: true,
                        video: false
                    }
                }
            }).then(() => {
                log('Call initiated.');
            }).catch(error => {
                log(`Error initiating call: ${error}`);
            });

            inviter.stateChange.addListener(newState => {
                log(`Call state: ${newState}`);
                if (newState === SIP.SessionState.Established) {
                    remoteAudio.srcObject = inviter.sessionDescriptionHandler.remoteMediaStream;
                    remoteAudio.play();
                }
            });
        }
    });

    hangupButton.addEventListener('click', () => {
        if (inviter) {
            inviter.bye();
            inviter = null;
            remoteAudio.srcObject = null;
            log('Call terminated.');
        }
    });

    addBlfButton.addEventListener('click', () => {
        const blfUri = blfUriInput.value;
        if (!blfUri) {
            log('Please enter a BLF SIP URI.');
            return;
        }

        if (userAgent) {
            const target = SIP.URI.parse(blfUri);
            subscriber = new SIP.Subscriber(userAgent, target, 'dialog');

            subscriber.delegate = {
                onNotify: (notification) => {
                    const body = notification.request.body;
                    const status = /<state>(.*?)<\/state>/.exec(body)[1];
                    updateBlfButton(blfUri, status);
                }
            };

            subscriber.subscribe().catch(error => {
                log(`Error subscribing to BLF: ${error}`);
            });

            createBlfButton(blfUri);
        }
    });

    function createBlfButton(uri) {
        const button = document.createElement('button');
        button.id = `blf-${uri}`;
        button.textContent = uri;
        button.classList.add('blf-button');
        blfButtons.appendChild(button);
    }

    function updateBlfButton(uri, status) {
        const button = document.getElementById(`blf-${uri}`);
        if (button) {
            button.className = 'blf-button';
            switch (status) {
                case 'terminated':
                    button.classList.add('idle');
                    break;
                case 'early':
                    button.classList.add('ringing');
                    break;
                case 'confirmed':
                    button.classList.add('busy');
                    break;
            }
        }
    }
});
