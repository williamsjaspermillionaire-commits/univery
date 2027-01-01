import "./public-home.css";
import { hydrateEditorialImages } from "./editorial-images.mjs";
import { mountAirdropHero } from "./airdrop-hero.js";
import { POLICY_COPY } from "./legal.js";

const root = document.getElementById("app");
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

const icon = (name) => {
  const paths = {
    meal: '<path d="M4 10h16M6 10v9h12v-9M8 6h8M9 3v3m6-3v3M9 14h.01M12 14h.01M15 14h.01"/>',
    basket: '<path d="m4 10 2 10h12l2-10H4Zm4 0 4-7 4 7m-6 4v3m4-3v3"/>',
    store: '<path d="M3 10h18l-2-6H5l-2 6Zm2 0v10h14V10M9 20v-6h6v6"/>',
    services: '<path d="M12 3 4 7v5c0 5 3.4 8 8 9 4.6-1 8-4 8-9V7l-8-4Z"/><path d="m9 12 2 2 4-4"/>',
    discover: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
    order: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h3"/>',
    rider: '<circle cx="5" cy="17" r="3"/><circle cx="19" cy="17" r="3"/><path d="m5 17 5-8 4 8H5zm5-8h4l5 8m-9-8H8"/>',
    pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9.4 9.4 0 0 1-4-.9L3 21l1.7-4.4a8.2 8.2 0 1 1 16.3-5.1Z"/>',
    campus: '<path d="m3 9 9-5 9 5-9 5-9-5Z"/><path d="M7 11.3V16l5 3 5-3v-4.7M21 9v6"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.7 3.2 7.8 7.5 9.5 4.3-1.7 7.5-4.8 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h3a3 3 0 0 0 3-3v-3a3 3 0 0 1 3-3h1"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    bag: '<path d="M4 8h16l1 13H3zM8 8V6a4 4 0 0 1 8 0v2"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>'
  };
  return '<svg class="public-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.arrow) + "</svg>";
};

function policyDialog() {
  return '<dialog class="public-policy-dialog" aria-labelledby="public-policy-title"><button class="public-policy-close" type="button" aria-label="Close policy">×</button><div class="public-policy-content"></div></dialog>';
}

function renderPolicy(key) {
  const policy = POLICY_COPY[key];
  const dialog = root.querySelector(".public-policy-dialog");
  if (!policy || !dialog) return;
  const content = dialog.querySelector(".public-policy-content");
  content.innerHTML = '<span class="public-eyebrow">' + escapeHtml(policy.version) + '</span><h2 id="public-policy-title">' + escapeHtml(policy.title) + '</h2><p>' + escapeHtml(policy.intro) + '</p>' + (policy.sections || []).map(([heading, paragraphs]) => '<section class="public-policy-section"><h3>' + escapeHtml(heading) + '</h3>' + paragraphs.map((paragraph) => '<p>' + escapeHtml(paragraph) + '</p>').join("") + '</section>').join("") + '<p class="public-policy-note">' + escapeHtml(policy.launchNote || "This document requires review before public launch.") + '</p>';
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

const pages = ["home", "explore", "partners", "about", "help"];
const pageRoutes = { "/": "home", "/explore": "explore", "/partners": "partners", "/about": "about", "/help": "help" };
const pageTitles = {
  home: ["UNIVERY — Your campus. Your essentials. Delivered.", "Discover campus-wide stores, location-aware delivery, rider identity and order PIN verification. Learn cybersecurity, web development and more with UNIVERY. Starting at UNIPORT, Choba."],
  explore: ["Explore campus — UNIVERY", "Explore campus food, everyday essentials, local stores and services available through UNIVERY."],
  partners: ["Become a UNIVERY partner", "Learn how merchants, riders and campus ambassadors can apply to join UNIVERY."],
  about: ["About UNIVERY", "UNIVERY connects customers, campus businesses and delivery partners, starting at the University of Port Harcourt."],
  help: ["Help and FAQs — UNIVERY", "Answers about UNIVERY accounts, campus availability, orders and partner applications."]
};

function publicPage() {
  return pageRoutes[window.location.pathname.replace(/\/+$/, "") || "/"] || "home";
}

function updatePageMetadata(page) {
  const [title, description] = pageTitles[page];
  const url = 'https://univery.vercel.app' + (page === 'home' ? '/' : '/' + page);
  document.title = title;
  document.querySelector('meta[property="og:url"]')?.setAttribute("content", url);
  document.querySelector('meta[name="twitter:title"]')?.setAttribute("content", title);
  document.querySelector('meta[name="twitter:description"]')?.setAttribute("content", description);
  document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  document.querySelector('meta[property="og:title"]')?.setAttribute("content", title);
  document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
}

function pageIntro(eyebrow, title, copy) {
  return `<section class="public-page-intro public-wrap public-reveal"><span class="public-eyebrow">${eyebrow}</span><h1>${title}</h1><p>${copy}</p></section>`;
}

function servicesContent() {
  return `<div class="public-service-grid">
    <article class="public-service-card public-service-featured"><span class="public-service-icon">${icon("meal")}</span><h3>Food &amp; meals</h3><p>Lunch between lectures, snacks and meals from participating food businesses.</p></article>
    <article class="public-service-card"><span class="public-service-icon">${icon("basket")}</span><h3>Everyday essentials</h3><p>Groceries, drinks and daily necessities from nearby stores when listed.</p></article>
    <article class="public-service-card"><span class="public-service-icon">${icon("store")}</span><h3>Local shops</h3><p>Explore approved campus businesses and the goods they make available.</p></article>
    <article class="public-service-card"><span class="public-service-icon">${icon("services")}</span><h3>Campus services</h3><p>Printing, laundry and errands when participating providers list them.</p></article>
  </div><p class="public-small-note">${icon("check")} These categories are not live listings. The catalogue reflects participating businesses and active availability in delivery zones.</p>`;
}

function stepsContent() {
  return `<div class="public-steps">
    <article class="public-step"><span class="public-step-number">01</span><span class="public-step-icon">${icon("discover")}</span><h3>Find what you need</h3><p>Browse approved listings in your campus location.</p></article>
    <article class="public-step"><span class="public-step-number">02</span><span class="public-step-icon">${icon("order")}</span><h3>Review &amp; order</h3><p>Check your items, address, available payment methods and applicable charges.</p></article>
    <article class="public-step"><span class="public-step-number">03</span><span class="public-step-icon">${icon("rider")}</span><h3>Follow your delivery</h3><p>See updates in your account. Rider identity and handover PINs appear where enabled.</p></article>
  </div>`;
}

function partnersContent() {
  return `<div class="public-partner-grid">
    <article class="public-partner-card"><span class="public-partner-icon">${icon("store")}</span><span class="public-card-index">FOR MERCHANTS</span><h3>Bring your business closer to campus customers.</h3><p>Introduce your store, products or services to people in the campus community. Approved merchants can manage their storefront and orders through a dedicated workspace.</p><ul><li>Submit your business details for review</li><li>Keep listings and availability up to date</li><li>Handle orders through your merchant workspace</li></ul><button type="button" class="public-partner-link" data-public-auth="register" data-public-role="merchant">Register your business ${icon("arrow")}</button></article>
    <article class="public-partner-card"><span class="public-partner-icon">${icon("rider")}</span><span class="public-card-index">FOR RIDERS</span><h3>Help campus orders find their way.</h3><p>Register your interest in becoming a delivery partner. Rider access is reviewed, and delivery work depends on active operations and eligibility.</p><ul><li>Complete your account and rider application</li><li>Provide the requested verification details</li><li>Wait for review before rider access is granted</li></ul><button type="button" class="public-partner-link" data-public-auth="register" data-public-role="rider">Become a rider ${icon("arrow")}</button></article>
    <article class="public-partner-card"><span class="public-partner-icon">${icon("chat")}</span><span class="public-card-index">FOR AMBASSADORS</span><h3>Help more people discover campus businesses.</h3><p>Tell us you are interested in representing UNIVERY in your community. The application is reviewed before any ambassador access is provided.</p><ul><li>Share your interest through your account</li><li>Include the information requested in the application</li><li>Wait for the team to review your request</li></ul><button type="button" class="public-partner-link" data-public-auth="register" data-public-role="influencer">Become an ambassador ${icon("arrow")}</button></article>
  </div><p class="public-partner-note">Create your account first, then continue from Profile → Partner access. Applications are reviewed; submitting one does not grant automatic approval.</p>`;
}

function coverageContent() {
  return `<div class="public-coverage-inner">
    <div><span class="public-eyebrow">OUR FIRST CAMPUS COMMUNITY</span><h2>Starting close<br>to home.</h2><p>UNIVERY is starting at the University of Port Harcourt in Choba and nearby communities. Service availability depends on approved listings and active delivery zones.</p></div>
    <div class="public-coverage-card"><span class="public-coverage-pin">${icon("pin")}</span><span class="public-coverage-campus">UNIPORT</span><strong>Choba</strong><small>University of Port Harcourt<br>Rivers State, Nigeria</small><span class="public-zone-note">Availability varies by active delivery zone.</span><div class="public-map-lines" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div>
  </div>`;
}

function faqContent() {
  return `<div class="public-faq-list">
    <details><summary>What is UNIVERY? <span>+</span></summary><p>UNIVERY is a campus-focused platform for discovering approved local businesses, browsing their available listings and managing an order in one account. It also provides separate workspaces for approved merchants and delivery partners.</p></details>
    <details><summary>Who can use UNIVERY? <span>+</span></summary><p>People can create a customer account and complete campus setup to use customer features. Merchant, rider and ambassador access is separate from a customer account: you must submit the relevant application and wait for review.</p></details>
    <details><summary>Where is UNIVERY currently available? <span>+</span></summary><p>UNIVERY is starting at the University of Port Harcourt in Choba and nearby communities. This does not mean every street or service is covered. The stores and delivery options shown to you depend on current approved listings and active delivery zones.</p></details>
    <details><summary>What can I find on UNIVERY? <span>+</span></summary><p>Depending on local participating businesses, listings may include meals, groceries, everyday essentials and campus services. The catalogue reflects what is actually approved and available; categories on this website are not a promise that every option is currently listed.</p></details>
    <details><summary>How do I place an order? <span>+</span></summary><p>Create an account, finish campus setup, then choose from the listings available to your location. Add the items you want, review your delivery details and follow checkout. The payment options and charges that apply are shown for that order before you confirm it.</p></details>
    <details><summary>Can I follow my delivery? <span>+</span></summary><p>Your account shows order status and relevant updates. The level of live tracking or direct messaging depends on the order's current workflow and what is enabled for that delivery.</p></details>
    <details><summary>Can I register my business? <span>+</span></summary><p>Yes. Create an account, complete campus setup and open Profile → Partner access to submit a merchant application. The team reviews applications before merchant access is granted; applying does not automatically approve a storefront.</p></details>
    <details><summary>How can I become a rider or ambassador? <span>+</span></summary><p>Create an account and use Profile → Partner access to submit the appropriate application. You will be asked for role-specific information. Applications are reviewed, and access is available only after approval.</p></details>
    <details><summary>How can I contact support? <span>+</span></summary><p>Sign in and open Help &amp; support in your account to send a request to UNIVERY. This keeps your conversation attached to your account so support can follow up on the relevant issue.</p></details>
    <details><summary>Is registration free? <span>+</span></summary><p>Customer account setup does not request payment. Applicable order charges, when present, are shown during checkout. Partner terms and any role-specific requirements are provided through the application process.</p></details>
  </div>`;
}

function campusStoryContent() {
  return `    <div class="public-signal-ticker" aria-label="Discover, order, track and learn"><div class="public-signal-track"><span>DISCOVER CAMPUS</span><i>✳</i><span>SHOP LOCAL</span><i>✳</i><span>TRACK YOUR ORDER</span><i>✳</i><span>MEET YOUR RIDER</span><i>✳</i><span>LEARN TECH SKILLS</span><i>✳</i><span>DISCOVER CAMPUS</span><i>✳</i><span>SHOP LOCAL</span><i>✳</i><span>TRACK YOUR ORDER</span><i>✳</i><span>MEET YOUR RIDER</span><i>✳</i><span>LEARN TECH SKILLS</span><i>✳</i></div></div>
    <section class="public-scroll-story" aria-label="How a UNIVERY order journey works">
      <div class="public-wrap">
        <div class="public-story-heading public-reveal"><span class="public-eyebrow">THE JOURNEY, IN MOTION</span><h2>One simple flow.<br><em>Every step connected.</em></h2><p>Scroll through the journey to see how discovery, rider assignment and a verified handover fit together. This is an illustrative walkthrough, not a live order.</p></div>
        <div class="public-story-layout">
          <div class="public-story-stage" data-active-step="0" aria-hidden="true">
            <div class="public-story-stage-grid"></div><div class="public-story-orbit public-story-orbit-a"></div><div class="public-story-orbit public-story-orbit-b"></div>
            <div class="public-story-node public-story-node-store"><span>▣</span><small>LOCAL STORE</small></div>
            <div class="public-story-route"><i></i><i></i><i></i></div>
            <div class="public-story-node public-story-node-rider"><span>↗</span><small>YOUR RIDER</small></div>
            <div class="public-story-node public-story-node-home"><span>⌖</span><small>YOUR DOOR</small></div>
            <div class="public-story-stage-caption"><span class="public-story-stage-number">01</span><span><b>DISCOVER</b><small>Campus stores, one place</small></span><i></i></div>
          </div>
          <div class="public-story-steps">
            <article class="public-story-step is-active" data-story-step="0"><span class="public-story-step-no">01 / DISCOVER</span><h3>Find what you need.</h3><p>Explore participating campus stores and check the listings available to your location.</p><span class="public-story-step-line"></span></article>
            <article class="public-story-step" data-story-step="1"><span class="public-story-step-no">02 / CONNECT</span><h3>Your delivery takes shape.</h3><p>When an order is accepted, the order journey connects the store, assigned rider and customer.</p><span class="public-story-step-line"></span></article>
            <article class="public-story-step" data-story-step="2"><span class="public-story-step-no">03 / VERIFY</span><h3>Complete the handover.</h3><p>Use order PIN checks where enabled to help the right people confirm pickup and delivery.</p><span class="public-story-step-line"></span></article>
          </div>
        </div>
      </div>
    </section>
    <section class="public-photo-showcase" aria-labelledby="public-photo-title">
      <div class="public-wrap">
        <div class="public-photo-heading public-reveal"><div><span class="public-eyebrow">THE CAMPUS, IN FULL COLOUR</span><h2 id="public-photo-title">Made for the rhythm<br><em>of everyday life.</em></h2></div><p>Food, local businesses, campus connections and deliveries are part of the bigger picture. These are illustrative photographs—not actual UNIVERY merchants, riders or live listings.</p></div>
        <div class="public-photo-grid">
          <figure class="public-photo-card public-photo-students public-reveal"><img data-univery-image src="https://images.unsplash.com/photo-1758270705317-3ef6142d306f?auto=format&amp;fit=crop&amp;w=1200&amp;q=78" srcset="https://images.unsplash.com/photo-1758270705317-3ef6142d306f?auto=format&amp;fit=crop&amp;w=480&amp;q=78 480w, https://images.unsplash.com/photo-1758270705317-3ef6142d306f?auto=format&amp;fit=crop&amp;w=800&amp;q=78 800w, https://images.unsplash.com/photo-1758270705317-3ef6142d306f?auto=format&amp;fit=crop&amp;w=1200&amp;q=78 1200w, https://images.unsplash.com/photo-1758270705317-3ef6142d306f?auto=format&amp;fit=crop&amp;w=1600&amp;q=78 1600w" sizes="(max-width:560px) 48vw, (max-width:900px) 48vw, (max-width:1480px) 38vw, 550px" alt="University students collaborating around a laptop" width="1200" height="900" loading="lazy" decoding="async"><figcaption><span>01 / CAMPUS COMMUNITY</span><a href="https://unsplash.com/photos/diverse-group-of-students-gathered-around-a-laptop-8gAbl776pc0" target="_blank" rel="noopener noreferrer">Photo by Vitaly Gariev</a></figcaption></figure>
          <figure class="public-photo-card public-photo-food public-reveal"><img data-univery-image src="https://images.unsplash.com/photo-1639604269286-eed01134fc01?auto=format&amp;fit=crop&amp;w=900&amp;q=78" srcset="https://images.unsplash.com/photo-1639604269286-eed01134fc01?auto=format&amp;fit=crop&amp;w=480&amp;q=78 480w, https://images.unsplash.com/photo-1639604269286-eed01134fc01?auto=format&amp;fit=crop&amp;w=800&amp;q=78 800w, https://images.unsplash.com/photo-1639604269286-eed01134fc01?auto=format&amp;fit=crop&amp;w=1200&amp;q=78 1200w, https://images.unsplash.com/photo-1639604269286-eed01134fc01?auto=format&amp;fit=crop&amp;w=1600&amp;q=78 1600w" sizes="(max-width:560px) 48vw, (max-width:900px) 48vw, (max-width:1480px) 38vw, 550px" alt="A table of restaurant meals and a burger" width="900" height="700" loading="lazy" decoding="async"><figcaption><span>02 / FOOD &amp; EVERYDAY</span><a href="https://unsplash.com/photos/a-table-topped-with-plates-of-food-and-a-burger-H8pi3-YcF8k" target="_blank" rel="noopener noreferrer">Photo by Omar Maldonado</a></figcaption></figure>
          <figure class="public-photo-card public-photo-merchants public-reveal"><img data-univery-image src="https://images.unsplash.com/photo-1753351052277-a7ff634f0bd5?auto=format&amp;fit=crop&amp;w=900&amp;q=78" srcset="https://images.unsplash.com/photo-1753351052277-a7ff634f0bd5?auto=format&amp;fit=crop&amp;w=480&amp;q=78 480w, https://images.unsplash.com/photo-1753351052277-a7ff634f0bd5?auto=format&amp;fit=crop&amp;w=800&amp;q=78 800w, https://images.unsplash.com/photo-1753351052277-a7ff634f0bd5?auto=format&amp;fit=crop&amp;w=1200&amp;q=78 1200w, https://images.unsplash.com/photo-1753351052277-a7ff634f0bd5?auto=format&amp;fit=crop&amp;w=1600&amp;q=78 1600w" sizes="(max-width:560px) 48vw, (max-width:900px) 48vw, (max-width:1480px) 38vw, 550px" alt="Two baristas ready to serve customers in a coffee shop" width="900" height="700" loading="lazy" decoding="async"><figcaption><span>03 / LOCAL BUSINESSES</span><a href="https://unsplash.com/photos/two-baristas-are-ready-for-service-at-their-coffee-shop-C0yfUl0YXuI" target="_blank" rel="noopener noreferrer">Photo by Vitaly Gariev</a></figcaption></figure>
          <figure class="public-photo-card public-photo-rider public-reveal"><img data-univery-image src="https://images.unsplash.com/photo-1774560745853-bcd965d85d12?auto=format&amp;fit=crop&amp;w=900&amp;q=78" srcset="https://images.unsplash.com/photo-1774560745853-bcd965d85d12?auto=format&amp;fit=crop&amp;w=480&amp;q=78 480w, https://images.unsplash.com/photo-1774560745853-bcd965d85d12?auto=format&amp;fit=crop&amp;w=800&amp;q=78 800w, https://images.unsplash.com/photo-1774560745853-bcd965d85d12?auto=format&amp;fit=crop&amp;w=1200&amp;q=78 1200w, https://images.unsplash.com/photo-1774560745853-bcd965d85d12?auto=format&amp;fit=crop&amp;w=1600&amp;q=78 1600w" sizes="(max-width:560px) 48vw, (max-width:900px) 48vw, (max-width:1480px) 38vw, 550px" alt="A delivery cyclist riding through an urban street with a delivery backpack" width="900" height="700" loading="lazy" decoding="async"><figcaption><span>04 / LAST-MILE DELIVERY</span><a href="https://unsplash.com/photos/delivery-person-with-a-yellow-backpack-on-a-bicycle-3EGuF0LvPPM" target="_blank" rel="noopener noreferrer">Photo by Charles Puaud</a></figcaption></figure>
          <figure class="public-photo-card public-photo-market public-reveal"><img data-univery-image src="https://images.unsplash.com/photo-1732155512296-58a6d9d96bcd?auto=format&amp;fit=crop&amp;w=900&amp;q=78" srcset="https://images.unsplash.com/photo-1732155512296-58a6d9d96bcd?auto=format&amp;fit=crop&amp;w=480&amp;q=78 480w, https://images.unsplash.com/photo-1732155512296-58a6d9d96bcd?auto=format&amp;fit=crop&amp;w=800&amp;q=78 800w, https://images.unsplash.com/photo-1732155512296-58a6d9d96bcd?auto=format&amp;fit=crop&amp;w=1200&amp;q=78 1200w, https://images.unsplash.com/photo-1732155512296-58a6d9d96bcd?auto=format&amp;fit=crop&amp;w=1600&amp;q=78 1600w" sizes="(max-width:560px) 48vw, (max-width:900px) 48vw, (max-width:1480px) 38vw, 550px" alt="Fresh fruits and vegetables displayed at a grocery market" width="900" height="700" loading="lazy" decoding="async"><figcaption><span>05 / DAILY ESSENTIALS</span><a href="https://unsplash.com/photos/a-display-of-fruits-and-vegetables-at-a-grocery-store-29xFFbDfJ0I" target="_blank" rel="noopener noreferrer">Photo by Monica Jones</a></figcaption></figure>
        </div>
        <p class="public-photo-footnote">Photography is sourced from Unsplash and used under the Unsplash License. Photo credits link to the original contributor pages.</p>
      </div>
    </section>
`;
}

function pageContent(page) {
  if (page === "explore") return `${pageIntro("YOUR CAMPUS, CONNECTED", "More of campus,<br><em>within reach.</em>", "A campus day moves quickly. UNIVERY gives you one place to discover participating stores, explore what they have listed and understand the delivery options available for your location.")}
    <section class="public-section public-services"><div class="public-wrap"><div class="public-section-heading public-reveal"><div><span class="public-eyebrow">WHAT YOU CAN DISCOVER</span><h2>Good things,<br><em>closer to you.</em></h2></div><p>Browse categories that fit everyday campus life. The catalogue only shows approved businesses and currently available products or services; what you see can vary by area and store opening status.</p></div>${servicesContent()}</div></section>
    <section class="public-section public-how"><div class="public-wrap"><div class="public-section-heading public-how-heading public-reveal"><div><span class="public-eyebrow">FROM BROWSE TO DOORSTEP</span><h2>Campus convenience,<br><em>in three clear steps.</em></h2></div><p>Your account keeps the customer journey together, from campus setup and discovery through checkout and order updates.</p></div>${stepsContent()}<div class="public-process-note public-reveal"><span>${icon("shield")}</span><div><strong>Know what you are confirming</strong><p>Review your selected items, delivery details and the charges shown in checkout before you place an order. Payment choices depend on what is enabled for that order.</p></div></div></div></section>
    <section class="public-section public-coverage"><div class="public-wrap">${coverageContent()}</div></section>
    <section class="public-cta-band"><div class="public-wrap public-cta-band-inner"><div><span class="public-eyebrow">READY WHEN YOU ARE</span><h2>Take a look around your campus.</h2><p>Explore first. Create an account when you are ready to use customer features.</p></div><div><a class="public-button public-button-ink" href="/about">How UNIVERY works ${icon("arrow")}</a><button type="button" class="public-button public-button-lime" data-public-auth="register">Create an account ${icon("arrow")}</button></div></div></section>`;
  if (page === "partners") return `${pageIntro("GROW WITH YOUR CAMPUS", "There’s room for<br><em>you at UNIVERY.</em>", "UNIVERY brings local businesses, delivery partners and campus communities into one connected marketplace. If you would like to take part, start by creating an account and submitting the application that matches your role.")}
    <section class="public-partners"><div class="public-wrap"><div class="public-section-heading public-partners-heading public-reveal"><div><span class="public-eyebrow">THREE WAYS TO TAKE PART</span><h2>Bring what you do<br><em>to campus life.</em></h2></div><p>Each role has its own application and review. Tell us who you are and what you would like to do; an application is a request, not an approval.</p></div>${partnersContent()}</div></section>
    <section class="public-section public-partner-journey"><div class="public-wrap"><div class="public-section-heading public-reveal"><div><span class="public-eyebrow">A CLEAR STARTING POINT</span><h2>How partner access<br><em>gets started.</em></h2></div><p>There is no shortcut around review. Your account lets you submit an application and return to check its status.</p></div>
      <div class="public-partner-steps"><article class="public-reveal"><span>01</span><h3>Create your account</h3><p>Use the same UNIVERY account you can later use to sign in and follow your application.</p></article><article class="public-reveal"><span>02</span><h3>Choose a partner role</h3><p>Open Profile → Partner access and select merchant, rider or ambassador, then provide the requested information for that application.</p></article><article class="public-reveal"><span>03</span><h3>Submit for review</h3><p>Review the details before submitting. UNIVERY reviews partner requests before granting role access; timelines and outcomes are not guaranteed on this page.</p></article></div>
      <p class="public-partner-note public-partner-journey-note">Some roles require identity, business or vehicle information. Only provide the materials requested in the authenticated application flow.</p>
    </div></section>
    <section class="public-cta-band"><div class="public-wrap public-cta-band-inner"><div><span class="public-eyebrow">START WITH THE RIGHT ROLE</span><h2>Make your interest known.</h2><p>Choose your role when you create an account, then continue the application from Partner access.</p></div><button type="button" class="public-button public-button-lime" data-public-auth="register">Get started ${icon("arrow")}</button></div></section>`;
  if (page === "about") return `${pageIntro("MADE FOR CAMPUS LIFE", "A better way to connect<br><em>with your campus.</em>", "University life brings people, small businesses and everyday needs close together. UNIVERY is being built to make those connections easier to find and simpler to manage.")}
    <section class="public-section public-about"><div class="public-wrap public-about-grid">
      <div class="public-about-image public-reveal"><img data-univery-image data-blurhash="LLG8[LSibckCxN%LxukDxbo#kXxu" src="/uniport-campus-library.jpg" alt="Donald E. U. Ekong Library at the University of Port Harcourt" width="1080" height="631" loading="lazy" decoding="async"><span class="public-image-caption">UNIVERSITY OF PORT HARCOURT · CHOBA</span></div>
      <div class="public-about-copy public-reveal"><span class="public-eyebrow">A LOCAL START, A PRACTICAL PURPOSE</span><h2>Campus essentials,<br><em>connected.</em></h2><p>UNIVERY brings customer discovery, local business listings and delivery workflows into one platform. Instead of searching in different places, people can browse participating stores, see what is available and manage their order through an account.</p><p>For businesses and delivery partners, the platform provides role-specific application and workspace paths. Access is reviewed, and operational availability depends on approved participants and active zones.</p><ul class="public-benefits"><li>${icon("check")}Discover approved campus businesses in one place</li><li>${icon("check")}See available listings and order details before checkout</li><li>${icon("check")}Follow order progress and delivery updates where supported</li><li>${icon("check")}Keep customer and partner activity tied to one account</li></ul></div>
    </div></section>
    <section class="public-section public-principles"><div class="public-wrap"><div class="public-section-heading public-reveal"><div><span class="public-eyebrow">HOW WE APPROACH THE WORK</span><h2>Useful first.<br><em>Honest always.</em></h2></div><p>A reliable campus service depends on clear expectations. We focus on making availability visible and keeping each role within its intended workspace.</p></div>
      <div class="public-principle-grid"><article class="public-reveal"><span>${icon("campus")}</span><h3>Built around campus</h3><p>We start with a defined community rather than claiming broad coverage. Campus and delivery availability should reflect active service zones.</p></article><article class="public-reveal"><span>${icon("shield")}</span><h3>Access with review</h3><p>Partner roles are applied for separately. Business, rider and ambassador access is not granted simply by creating a customer account.</p></article><article class="public-reveal"><span>${icon("route")}</span><h3>Connected workflows</h3><p>Customers, merchants and delivery partners use role-specific tools that work with the same account and order journey.</p></article></div>
    </div></section>${campusStoryContent()}<section class="public-section public-coverage"><div class="public-wrap">${coverageContent()}</div></section>
    <section class="public-cta-band"><div class="public-wrap public-cta-band-inner"><div><span class="public-eyebrow">GET TO KNOW THE PLATFORM</span><h2>See what is available around campus.</h2><p>Explore the service categories and current coverage before deciding whether to create an account.</p></div><a class="public-button public-button-ink" href="/explore">Explore campus ${icon("arrow")}</a></div></section>`;
  if (page === "help") return `${pageIntro("GOOD TO KNOW", "Questions,<br><em>answered.</em>", "Learn how accounts, campus availability, orders and partner applications work. If you already have an account and need help with a specific order, sign in to contact support.")}
    <section class="public-section public-faq"><div class="public-wrap public-faq-grid"><div class="public-faq-intro public-reveal"><span class="public-eyebrow">HELP BEFORE YOU BEGIN</span><h2>Clear answers<br><em>for campus life.</em></h2><p>We want you to know what to expect before you sign up or place an order. Browse the answers here, then sign in if you need help with your account or an existing order.</p><button type="button" class="public-text-link" data-public-auth="login">Sign in for account support ${icon("arrow")}</button></div>${faqContent()}</div></section>
    <section class="public-help-card-section"><div class="public-wrap"><article class="public-help-card public-reveal"><span class="public-help-icon">${icon("chat")}</span><div><span class="public-eyebrow">NEED HELP WITH SOMETHING SPECIFIC?</span><h2>We can help from inside your account.</h2><p>For questions tied to an order or your profile, sign in and open Help &amp; support. That gives the support team the context needed to respond to your request.</p></div><button type="button" class="public-button public-button-lime" data-public-auth="login">Sign in for support ${icon("arrow")}</button></article></div></section>`;
  return `<section class="public-hero public-wrap">
      <div class="public-hero-copy"><span class="public-eyebrow"><i></i> CAMPUS LIFE, MADE EASIER</span><h1>Your campus.<br>Your essentials.<br><em>Delivered.</em></h1>
        <p>From a meal between lectures to the everyday essentials you forgot to pick up, UNIVERY helps you discover participating campus businesses and manage delivery in one connected place.</p>
        <div class="public-hero-actions"><button type="button" class="public-button public-button-lime" data-public-auth="register">Get started ${icon("arrow")}</button><a class="public-button public-button-glass" href="/explore">Explore campus ${icon("arrow")}</a></div>
        <div class="public-location">${icon("pin")}<span><small>STARTING AT</small><strong>University of Port Harcourt · Choba</strong></span></div>
      </div>
      <div class="public-hero-visual"><img src="/francis-odeyemi-campus.jpg" alt="Students using their phones together on campus" width="1920" height="1280" fetchpriority="high"><canvas class="public-particle-canvas" aria-hidden="true"></canvas><div class="public-hero-hud" aria-hidden="true">
        <svg class="public-hud-orbit" viewBox="0 0 520 420" fill="none"><defs><linearGradient id="univery-route-gradient" x1="55" y1="350" x2="455" y2="65" gradientUnits="userSpaceOnUse"><stop stop-color="#C8FF45" stop-opacity=".08"/><stop offset=".52" stop-color="#C8FF45"/><stop offset="1" stop-color="#F7F7F2" stop-opacity=".22"/></linearGradient></defs><path class="public-hud-route" d="M42 335C92 335 89 262 158 262S215 330 273 244 337 182 362 202 397 112 478 72" stroke="url(#univery-route-gradient)" stroke-width="2" stroke-dasharray="5 9" stroke-linecap="round"/><circle cx="42" cy="335" r="7" fill="#C8FF45"/><circle cx="42" cy="335" r="15" stroke="#C8FF45" stroke-opacity=".65"/><circle cx="273" cy="244" r="5" fill="#C8FF45"/><circle cx="273" cy="244" r="13" stroke="#C8FF45" stroke-opacity=".55"/><circle cx="478" cy="72" r="7" fill="#C8FF45"/><circle cx="478" cy="72" r="17" stroke="#C8FF45" stroke-opacity=".6"/></svg>
        <span class="public-hud-chip public-hud-chip-top"><i></i><b>UNIVERY NETWORK</b><small>CAMPUS CONNECTED</small></span>
        <span class="public-hud-chip public-hud-chip-bottom"><b>01</b><span><strong>DISCOVER</strong><small>LOCAL CAMPUS STORES</small></span></span>
        <span class="public-hud-crosshair public-hud-crosshair-one"></span><span class="public-hud-crosshair public-hud-crosshair-two"></span>
      </div><div class="public-matrix-rain" aria-hidden="true"><span>01 ﾕ 0 ﾘ 1 ﾊ 0 ﾐ 1 ﾖ 0 ﾗ 1 ﾇ 0 ﾄ 1 ﾅ 0 ﾎ 1 ﾏ 0 ﾕ 1 ﾘ</span><span>ﾊ 1 0 ﾐ ﾖ 1 ﾇ 0 ﾄ ﾅ 1 0 ﾎ ﾏ 0 ﾕ 1 ﾘ 0 ﾊ 1 ﾐ 0</span><span>0 ﾖ 1 ﾗ ﾇ 0 1 ﾄ ﾅ 0 ﾎ 1 ﾏ 0 ﾕ ﾘ 1 0 ﾊ ﾐ 1 ﾖ</span><span>ﾕ 0 1 ﾘ ﾊ 0 ﾐ 1 ﾖ ﾗ 0 ﾇ 1 ﾄ 0 ﾅ ﾎ 1 0 ﾏ ﾕ</span><span>1 ﾊ 0 ﾐ 1 ﾖ 0 ﾗ ﾇ 1 0 ﾄ ﾅ 1 ﾎ 0 ﾏ 1 ﾕ 0 ﾘ</span><span>ﾘ 0 ﾊ 1 ﾐ 0 ﾖ 1 ﾗ 0 ﾇ 1 ﾄ ﾅ 0 ﾎ 1 ﾏ 0 ﾕ 1</span><span>0 ﾐ 1 ﾖ ﾗ 0 ﾇ 1 ﾄ 0 ﾅ 1 ﾎ 0 ﾏ 1 ﾕ 0 ﾘ 1 ﾊ</span><span>ﾅ 1 ﾎ 0 ﾏ 1 ﾕ 0 ﾘ 1 ﾊ 0 ﾐ 1 ﾖ 0 ﾗ 1 ﾇ 0 ﾄ</span></div><div class="public-hero-scan" aria-hidden="true"></div><div class="public-hero-photo-shade"></div><div class="public-hero-label"><span class="public-label-icon">${icon("bag")}</span><span><small>ONE CAMPUS CONNECTION</small><strong>Stores, services and delivery</strong></span></div><div class="public-hero-location">${icon("pin")} UNIPORT · CHOBA</div></div>
    </section>
    <section class="public-section public-services public-home-discover" aria-labelledby="public-discover-title"><div class="public-wrap"><div class="public-section-heading"><div><span class="public-eyebrow">${icon("pin")} UNIPORT · CHOBA</span><h2 id="public-discover-title">What do you need<br><em>today?</em></h2></div><div class="public-discover-action"><p>Start with your campus. Explore how discovery works or create an account to check approved listings for your location.</p><a class="public-button public-button-lime" href="/explore">Explore campus ${icon("arrow")}</a></div></div>${servicesContent()}</div></section>
    <section class="public-section public-how public-home-how"><div class="public-wrap"><div class="public-section-heading public-how-heading"><div><span class="public-eyebrow">HOW UNIVERY WORKS</span><h2>Three simple steps.</h2></div><p>From the store to your doorstep, all in your UNIVERY account.</p></div>${stepsContent()}<div class="public-journey-features" aria-label="Order features where supported"><span>${icon("pin")} Location-aware discovery</span><span>${icon("rider")} Assigned rider photo</span><span>${icon("shield")} Pickup &amp; delivery PINs</span></div><div class="public-journey-action"><button type="button" class="public-button public-button-lime" data-public-auth="register">Create an account ${icon("arrow")}</button><span>Already a customer? <button type="button" class="public-inline-auth" data-public-auth="login">Sign in</button></span></div></div></section>
    <section class="public-section public-coverage"><div class="public-wrap">${coverageContent()}</div></section>
    <section class="public-partners public-home-partners"><div class="public-wrap"><div class="public-section-heading public-partners-heading"><div><span class="public-eyebrow">FOR LOCAL BUSINESSES &amp; DELIVERY PARTNERS</span><h2>Grow with<br><em>your campus.</em></h2></div><p>Explore merchant, rider and ambassador opportunities. Every partner application is reviewed before access is granted.</p></div><div class="public-partner-grid">
      <article class="public-partner-card"><span class="public-partner-icon">${icon("store")}</span><h3>Merchants</h3><p>List your products or services and manage accepted orders in a dedicated workspace.</p><button type="button" class="public-partner-link" data-public-auth="register" data-public-role="merchant">Register your business ${icon("arrow")}</button></article>
      <article class="public-partner-card"><span class="public-partner-icon">${icon("rider")}</span><h3>Riders</h3><p>Apply to deliver orders when operations and eligibility allow.</p><button type="button" class="public-partner-link" data-public-auth="register" data-public-role="rider">Become a rider ${icon("arrow")}</button></article>
      <article class="public-partner-card"><span class="public-partner-icon">${icon("chat")}</span><h3>Ambassadors</h3><p>Help introduce participating businesses to the campus community.</p><button type="button" class="public-partner-link" data-public-auth="register" data-public-role="influencer">Become an ambassador ${icon("arrow")}</button></article>
    </div><div class="public-inline-link"><a class="public-text-link" href="/partners">View partner requirements ${icon("arrow")}</a></div></div></section>
    <section class="public-tech-learning" id="learn-tech">
      <div class="public-tech-glow" aria-hidden="true"></div>
      <div class="public-tech-inner public-wrap">
        <div class="public-tech-copy"><span class="public-eyebrow">YOUR NEXT CHAPTER STARTS HERE</span><h2>Curious about tech?<br><em>Let's build your skills.</em></h2><p>A separate learning enquiry for people interested in tech. Tell us what you want to learn; WhatsApp opens a draft you can review and send to the UNIVERY team.</p><div class="public-tech-tags"><span>Cybersecurity</span><span>Web development</span><span>Programming</span><span>Data analysis</span><span>Networking &amp; ICT</span><span>Roblox development</span></div></div>
        <form class="public-tech-form" id="public-tech-form">
          <div class="public-tech-form-head"><span class="public-tech-form-icon">${icon("campus")}</span><div><strong>Find your learning path</strong><small>Learning enquiry · WhatsApp follow-up</small></div></div>
          <div class="public-tech-field"><label for="public-tech-name">Your name</label><input id="public-tech-name" name="name" autocomplete="name" maxlength="80" required placeholder="e.g. Ada John"></div>
          <div class="public-tech-field"><label for="public-tech-contact">Phone or email</label><input id="public-tech-contact" name="contact" maxlength="120" required placeholder="How can we reach you?"></div>
          <div class="public-tech-field"><label for="public-tech-skill">What would you like to learn?</label><select id="public-tech-skill" name="skill" required><option value="">Choose a tech skill</option><option>Cybersecurity &amp; ethical hacking</option><option>Web development</option><option>Software development &amp; programming</option><option>Data analysis</option><option>Networking &amp; ICT</option><option>Roblox development</option><option>Data annotation</option><option>UI/UX design</option><option>Cloud computing &amp; DevOps</option><option>Other tech skill</option></select></div>
          <div class="public-tech-field"><label for="public-tech-level">Your current level</label><select id="public-tech-level" name="level" required><option value="">Select your level</option><option>Complete beginner</option><option>Basic knowledge</option><option>Intermediate</option><option>Advanced</option></select></div>
          <div class="public-tech-field public-tech-wide"><label for="public-tech-goal">What do you hope to achieve? <span>(optional)</span></label><textarea id="public-tech-goal" name="goal" rows="2" maxlength="500" placeholder="Tell us what you want to build or learn"></textarea></div>
          <button class="public-button public-button-lime public-tech-submit" type="submit">Continue to WhatsApp ${icon("arrow")}</button>
          <small class="public-tech-privacy">WhatsApp opens with your details filled in. You choose whether to send them.</small>
        </form>
      </div>
    </section>
    <section class="public-home-faq public-section"><div class="public-wrap public-faq-grid"><div class="public-faq-intro public-reveal"><span class="public-eyebrow">A FEW THINGS TO KNOW</span><h2>Good questions.<br><em>Clear answers.</em></h2><p>New to UNIVERY? Start with the basics about availability, orders and partner applications.</p><a class="public-text-link" href="/help">Visit help and FAQs ${icon("arrow")}</a></div><div class="public-faq-list public-home-faq-preview"><details><summary>Where is UNIVERY available? <span>+</span></summary><p>We are starting at the University of Port Harcourt in Choba and nearby communities. Active stores and delivery options depend on approved listings and service zones.</p></details><details><summary>Do I need an account to order? <span>+</span></summary><p>Yes. Create an account and complete campus setup to use customer ordering features. You can explore this public website before signing up.</p></details><details><summary>Are partner applications automatically approved? <span>+</span></summary><p>No. Merchant, rider and ambassador applications are reviewed before access is granted.</p></details></div></div></section>
`;
}

export function renderPublicHome() {
  if (!root) return;
  const page = publicPage();
  const year = new Date().getFullYear();
  updatePageMetadata(page);
  root.innerHTML = `
    <div class="public-site" data-public-page="${page}">
      <div class="public-scroll-progress" aria-hidden="true"><span></span></div>
      <header class="public-header"><div class="public-header-inner">
        <a class="public-brand" href="/" aria-label="UNIVERY home"><span class="brand-mark"><span></span><span></span><span></span></span><span>univery</span></a>
        <button class="public-menu-toggle" type="button" aria-label="Open navigation" aria-expanded="false">${icon("menu")}</button>
        <nav class="public-nav" aria-label="Main navigation">${pages.map((item) => `<a href="${item === "home" ? "/" : `/${item}`}"${page === item ? ' class="is-current" aria-current="page"' : ""}>${item === "home" ? "Home" : item[0].toUpperCase() + item.slice(1)}</a>`).join("")}
          <div class="public-mobile-auth"><button type="button" data-public-auth="login">Sign in</button><button type="button" class="public-mobile-start" data-public-auth="register">Get started ${icon("arrow")}</button></div>
        </nav>
        <div class="public-header-actions"><label class="univery-theme-control public-theme-control"><span aria-hidden="true">◐</span><select aria-label="Appearance" data-univery-theme-select>${(window.UNIVERY_THEME?.optionsMarkup() || '<option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>')}</select></label><button type="button" class="public-signin" data-public-auth="login">Sign in</button><button type="button" class="public-button public-button-lime" data-public-auth="register">Get started ${icon("arrow")}</button></div>
      </div></header>
      <main>${pageContent(page)}</main>
      <footer class="public-footer"><div class="public-wrap">
        <div class="public-footer-main"><div class="public-footer-brand"><a class="public-brand" href="/" aria-label="UNIVERY home"><span class="brand-mark"><span></span><span></span><span></span></span><span>univery</span></a><p>Campus life, made easier. Discover local campus businesses and services in one place.</p><span class="public-footer-location">${icon("pin")} Starting at UNIPORT · Choba</span></div>
          <div class="public-footer-links"><div><strong>Discover</strong><a href="/explore">Explore campus</a><a href="/about">About UNIVERY</a><a href="/help">FAQs and support</a></div><div><strong>Join UNIVERY</strong><a href="/partners">Partner opportunities</a><button type="button" data-public-auth="register">Create account</button><button type="button" data-public-auth="register" data-public-role="merchant">Register a business</button><button type="button" data-public-auth="register" data-public-role="rider">Become a rider</button><button type="button" data-public-auth="register" data-public-role="influencer">Become an ambassador</button></div><div><strong>Your account</strong><button type="button" data-public-auth="login">Sign in</button><button type="button" data-public-auth="login">Help &amp; support</button><button type="button" data-public-policy="privacy">Privacy notice</button><button type="button" data-public-policy="terms">Terms &amp; conditions</button></div></div>
        </div><div class="public-footer-bottom"><span>© ${year} UNIVERY. All rights reserved.</span><span>University of Port Harcourt · Choba, Nigeria</span></div>
      </div></footer>${policyDialog()}
    </div>`;

  hydrateEditorialImages(root);
  mountAirdropHero(root);
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const particleCanvas = root.querySelector(".public-particle-canvas");
  const particleHost = particleCanvas?.parentElement;
  if (particleCanvas && particleHost && !reduceMotion) {
    const context = particleCanvas.getContext("2d", { alpha: true });
    if (context) {
      let width = 0, height = 0, frame = 0, pointerX = -1000, pointerY = -1000;
      const compact = window.matchMedia?.("(max-width: 760px)").matches;
      const particles = Array.from({ length: compact ? 28 : 58 }, () => ({
        x: Math.random(), y: Math.random(), size: Math.random() * 1.5 + 0.45,
        speed: Math.random() * 0.00045 + 0.00012, drift: (Math.random() - 0.5) * 0.00022,
        phase: Math.random() * Math.PI * 2
      }));
      const resize = () => {
        const rect = particleHost.getBoundingClientRect();
        width = Math.max(1, rect.width); height = Math.max(1, rect.height);
        const dpr = Math.min(window.devicePixelRatio || 1, compact ? 1 : 1.5);
        particleCanvas.width = Math.round(width * dpr); particleCanvas.height = Math.round(height * dpr);
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      const draw = (time) => {
        if (document.visibilityState !== "visible") { frame = 0; return; }
        context.clearRect(0, 0, width, height);
        const points = particles.map((p) => {
          p.y -= p.speed * 16; p.x += p.drift * 16;
          if (p.y < -0.04) { p.y = 1.04; p.x = Math.random(); }
          if (p.x < -0.04) p.x = 1.04; if (p.x > 1.04) p.x = -0.04;
          const pulse = 0.55 + Math.sin(time * 0.0008 + p.phase) * 0.25;
          return { x: p.x * width, y: p.y * height, r: p.size, a: pulse };
        });
        for (let i = 0; i < points.length; i++) {
          const a = points[i];
          for (let j = i + 1; j < points.length; j++) {
            const b = points[j], dx = a.x - b.x, dy = a.y - b.y, distance = Math.hypot(dx, dy);
            if (distance < (compact ? 72 : 105)) {
              context.strokeStyle = "rgba(200,255,69," + ((1 - distance / (compact ? 72 : 105)) * 0.17) + ")";
              context.lineWidth = 0.65; context.beginPath(); context.moveTo(a.x, a.y); context.lineTo(b.x, b.y); context.stroke();
            }
          }
          const dx = pointerX - a.x, dy = pointerY - a.y, distance = Math.hypot(dx, dy);
          if (distance < 125) { context.strokeStyle = "rgba(200,255,69," + ((1 - distance / 125) * 0.42) + ")"; context.lineWidth = 0.8; context.beginPath(); context.moveTo(a.x, a.y); context.lineTo(pointerX, pointerY); context.stroke(); }
          context.fillStyle = "rgba(211,255,116," + a.a + ")"; context.beginPath(); context.arc(a.x, a.y, a.r, 0, Math.PI * 2); context.fill();
        }
        frame = window.requestAnimationFrame(draw);
      };
      const start = () => { if (!frame && document.visibilityState === "visible") frame = window.requestAnimationFrame(draw); };
      const stop = () => { if (frame) window.cancelAnimationFrame(frame); frame = 0; };
      resize(); start();
      if ("ResizeObserver" in window) new ResizeObserver(resize).observe(particleHost); else window.addEventListener("resize", resize, { passive: true });
      particleHost.addEventListener("pointermove", (event) => { const rect = particleHost.getBoundingClientRect(); pointerX = event.clientX - rect.left; pointerY = event.clientY - rect.top; }, { passive: true });
      particleHost.addEventListener("pointerleave", () => { pointerX = -1000; pointerY = -1000; }, { passive: true });
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") start(); else stop(); });
    }
  }
  if (!reduceMotion && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) {
    root.querySelectorAll(".public-feature-float, .public-service-card, .public-partner-card").forEach((card) => {
      card.addEventListener("pointermove", (event) => {
        const rect = card.getBoundingClientRect(), x = (event.clientX - rect.left) / rect.width - 0.5, y = (event.clientY - rect.top) / rect.height - 0.5;
        card.style.setProperty("--tilt-x", (y * -4).toFixed(2) + "deg"); card.style.setProperty("--tilt-y", (x * 5).toFixed(2) + "deg");
      }, { passive: true });
      card.addEventListener("pointerleave", () => { card.style.setProperty("--tilt-x", "0deg"); card.style.setProperty("--tilt-y", "0deg"); }, { passive: true });
    });
    root.querySelectorAll(".public-button-lime").forEach((button) => {
      button.addEventListener("pointermove", (event) => { const rect = button.getBoundingClientRect(); button.style.setProperty("--magnetic-x", ((event.clientX - rect.left - rect.width / 2) * 0.08).toFixed(1) + "px"); button.style.setProperty("--magnetic-y", ((event.clientY - rect.top - rect.height / 2) * 0.1).toFixed(1) + "px"); }, { passive: true });
      button.addEventListener("pointerleave", () => { button.style.setProperty("--magnetic-x", "0px"); button.style.setProperty("--magnetic-y", "0px"); }, { passive: true });
    });
  }
  const scrollProgress = root.querySelector(".public-scroll-progress > span");
  const updateScrollProgress = () => {
    if (!scrollProgress) return;
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    scrollProgress.style.transform = "scaleX(" + progress + ")";
  };
  if (scrollProgress) {
    let progressFrame = 0;
    updateScrollProgress();
    window.addEventListener("scroll", () => {
      if (progressFrame) return;
      progressFrame = window.requestAnimationFrame(() => { updateScrollProgress(); progressFrame = 0; });
    }, { passive: true });
    window.addEventListener("resize", updateScrollProgress, { passive: true });
  }
  const heroVisual = root.querySelector(".public-hero-visual");
  const storyStage = root.querySelector(".public-story-stage");
  const finePointer = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
  if (!reduceMotion && finePointer) {
    [heroVisual, storyStage].filter(Boolean).forEach((surface) => {
      surface.addEventListener("pointermove", (event) => {
        const rect = surface.getBoundingClientRect();
        const x = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const y = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        surface.style.setProperty("--public-tilt-x", (y * -3.2).toFixed(2) + "deg");
        surface.style.setProperty("--public-tilt-y", (x * 3.8).toFixed(2) + "deg");
        surface.style.setProperty("--public-pointer-x", (x * 100 + 50).toFixed(1) + "%");
        surface.style.setProperty("--public-pointer-y", (y * 100 + 50).toFixed(1) + "%");
      }, { passive: true });
      surface.addEventListener("pointerleave", () => {
        surface.style.setProperty("--public-tilt-x", "0deg");
        surface.style.setProperty("--public-tilt-y", "0deg");
        surface.style.setProperty("--public-pointer-x", "50%");
        surface.style.setProperty("--public-pointer-y", "50%");
      }, { passive: true });
    });
  }
  const storySteps = [...root.querySelectorAll("[data-story-step]")];
  const storyCaption = root.querySelector(".public-story-stage-caption");
  const storyLabels = [["01","DISCOVER","Campus stores, one place"],["02","CONNECT","Your delivery takes shape"],["03","VERIFY","A confirmed handover"]];
  if (storySteps.length && storyCaption) {
    const activateStoryStep = (index) => {
      storySteps.forEach((step, stepIndex) => step.classList.toggle("is-active", stepIndex === index));
      const [number,label,detail] = storyLabels[index] || storyLabels[0];
      storyCaption.classList.remove("is-changing");
      window.requestAnimationFrame(() => storyCaption.classList.add("is-changing"));
      storyCaption.querySelector(".public-story-stage-number").textContent = number;
      storyCaption.querySelector("b").textContent = label;
      storyCaption.querySelector("small").textContent = detail;
      root.querySelector(".public-story-stage")?.setAttribute("data-active-step", String(index));
    };
    if (!reduceMotion && "IntersectionObserver" in window) {
      const storyObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => { if (entry.isIntersecting) activateStoryStep(Number(entry.target.dataset.storyStep)); });
      }, { threshold: 0.58, rootMargin: "-12% 0px -18% 0px" });
      storySteps.forEach((step) => storyObserver.observe(step));
    } else {
      storySteps.forEach((step, index) => step.classList.toggle("is-active", index === 0));
    }
  }
  if (!reduceMotion && "IntersectionObserver" in window) {
    const revealTargets = root.querySelectorAll(".public-reveal, .public-service-card, .public-step, .public-partner-card, .public-value-grid > div, .public-principle-grid > article, .public-home-link-grid > a, .public-feature-float, .public-home-journey, .public-about-image, .public-about-copy, .public-tech-copy, .public-tech-form, .public-faq-list details, .public-final-inner > div");
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.remove("public-reveal-pending");
        entry.target.classList.add("public-reveal-visible");
        currentObserver.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -36px 0px" });
    revealTargets.forEach((element, index) => {
      element.classList.add("public-reveal-pending");
      element.style.setProperty("--public-reveal-delay", `${(index % 4) * 75}ms`);
      observer.observe(element);
    });
  }
  const photoCards = [...root.querySelectorAll(".public-photo-card")];
  if (photoCards.length && !reduceMotion && window.matchMedia?.("(min-width: 761px)").matches) {
    const visiblePhotoCards = new Set();
    const photoObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visiblePhotoCards.add(entry.target);
        else visiblePhotoCards.delete(entry.target);
      });
      updatePhotoParallax();
    }, { rootMargin: "100px 0px 100px 0px" });
    let photoFrame = 0;
    const updatePhotoParallax = () => {
      if (photoFrame) return;
      photoFrame = window.requestAnimationFrame(() => {
        const viewportCenter = window.innerHeight * 0.5;
        visiblePhotoCards.forEach((card) => {
          const rect = card.getBoundingClientRect();
          const offset = Math.max(-18, Math.min(18, (viewportCenter - (rect.top + rect.height * 0.5)) * 0.035));
          card.style.setProperty("--public-photo-parallax", offset.toFixed(1) + "px");
        });
        photoFrame = 0;
      });
    };
    photoCards.forEach((card, index) => {
      card.style.setProperty("--public-reveal-delay", (index * 105) + "ms");
      photoObserver.observe(card);
    });
    window.addEventListener("scroll", updatePhotoParallax, { passive: true });
    window.addEventListener("resize", updatePhotoParallax, { passive: true });
  }

  const menuToggle = root.querySelector(".public-menu-toggle");
  const nav = root.querySelector(".public-nav");
  menuToggle?.addEventListener("click", () => {
    const open = menuToggle.getAttribute("aria-expanded") !== "true";
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    menuToggle.innerHTML = icon(open ? "close" : "menu");
    nav?.classList.toggle("is-open", open);
  });
  root.querySelectorAll("[data-public-auth]").forEach((button) => button.addEventListener("click", () => {
    window.UNIVERY_OPEN_AUTH?.(button.dataset.publicAuth, button.dataset.publicRole || "");
  }));
  root.querySelectorAll("[data-public-policy]").forEach((button) => button.addEventListener("click", () => renderPolicy(button.dataset.publicPolicy)));
  root.querySelector("#public-tech-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const fields = ["name", "contact", "skill", "level"];
    if (fields.some((field) => !String(data.get(field) || "").trim())) {
      form.reportValidity();
      return;
    }
    const clean = (value) => String(value || "").replace(/[\r\n]+/g, " ").trim();
    const submittedAt = new Date().toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
    const message = [
      "📩 UNIVERY | TECH SKILL ENQUIRY",
      "━━━━━━━━━━━━━━━━━━━━",
      "",
      "👤 APPLICANT DETAILS",
      "Name: " + clean(data.get("name")),
      "Preferred contact: " + clean(data.get("contact")),
      "",
      "🎯 LEARNING PATH",
      "Skill: " + clean(data.get("skill")),
      "Current level: " + clean(data.get("level")),
      "",
      "🧭 LEARNING GOAL",
      clean(data.get("goal")) || "Not specified",
      "",
      "🗂️ REQUEST DETAILS",
      "Source: Public homepage",
      "Received: " + submittedAt,
      "━━━━━━━━━━━━━━━━━━━━",
      "UNIVERY team: Please follow up with the applicant."
    ].join("\n");
    window.open("https://wa.me/2347077812780?text=" + encodeURIComponent(message), "_blank", "noopener,noreferrer");
  });
  const dialog = root.querySelector(".public-policy-dialog");
  dialog?.querySelector(".public-policy-close")?.addEventListener("click", () => dialog.close());
  dialog?.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}
