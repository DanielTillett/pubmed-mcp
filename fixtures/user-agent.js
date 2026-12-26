import axios from 'axios';

// Return the outgoing user agent as the provider error so that a test can read it.
axios.defaults.adapter = async config => {
  throw new Error('sent ' + config.headers['User-Agent'] + ';');
};
