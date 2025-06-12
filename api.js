async function getUserInterests(currentUser) {
    if (!currentUser) return 'The user is anonymous. Generate prompts based on generally popular, trending, and visually spectacular creative themes.';

    let interests = [];

    // 1. User's own projects
    try {
        const userProjectsResponse = await fetch(`/api/v1/users/${currentUser.username}/projects?first=30&posted=true&sort_by=updated_at`);
        if (userProjectsResponse.ok) {
            const userProjects = await userProjectsResponse.json();
            userProjects.projects.data.forEach(p => {
                if (p.project.title) interests.push(p.project.title);
                if (p.site && p.site.prompt && p.site.prompt.text) {
                    interests.push(p.site.prompt.text);
                }
            });
        }
    } catch (e) {
        console.error("Couldn't fetch user projects:", e);
    }

    // 2. Projects from followed users
    try {
        const followingResponse = await fetch(`/api/v1/users/${currentUser.username}/following?first=15`);
        if (followingResponse.ok) {
            const followingData = await followingResponse.json();
            const followedUsers = followingData.following.data.map(f => f.follow.user);

            for (const followedUser of followedUsers) {
                if (followedUser && followedUser.username) {
                    const followedProjectsResponse = await fetch(`/api/v1/users/${followedUser.username}/projects?first=5&posted=true&sort_by=updated_at`);
                    if (followedProjectsResponse.ok) {
                        const followedProjects = await followedProjectsResponse.json();
                        followedProjects.projects.data.forEach(p => {
                            if (p.project.title) interests.push(p.project.title);
                            if (p.site && p.site.prompt && p.site.prompt.text) {
                                interests.push(p.site.prompt.text);
                            }
                        });
                    }
                }
            }
        }
    } catch (e) {
        console.error("Couldn't fetch followed users' projects:", e);
    }

    // 3. User's liked projects
    try {
        const likedResponse = await fetch(`/api/v1/users/${currentUser.username}/likes?first=30`);
        if (likedResponse.ok) {
            const likedData = await likedResponse.json();
            likedData.likes.data.forEach(l => {
                if (l.project && l.project.title) interests.push(l.project.title);
                if (l.site && l.site.prompt && l.site.prompt.text) {
                    interests.push(l.site.prompt.text);
                }
            });
        }
    } catch(e) {
        console.error("Couldn't fetch user likes:", e);
    }

    if (interests.length > 0) {
        try {
            const uniqueInterests = [...new Set(interests)].join(', ');
            const completion = await websim.chat.completions.create({
                messages: [{
                    role: 'system',
                    content: 'You are an assistant that summarizes a list of topics and prompts into a concise list of key themes and interests. Extract the core concepts. Respond with a comma-separated list of no more than 10-15 key themes.'
                }, {
                    role: 'user',
                    content: `Here is a list of project titles and prompts from a user and people they follow: ${uniqueInterests}`
                }],
            });
            return `The user has shown interest in the following topics: ${completion.content}.`;
        } catch(e) {
            console.error("Error summarizing interests, using raw data:", e);
            return `The user has shown interest in: ${[...new Set(interests)].slice(0, 20).join(', ')}.`;
        }
    }

    return `The user's username is '${currentUser.username}' and their description is '${currentUser.description}'. They haven't created, liked, or followed anyone with public projects yet, so generate prompts based on generally popular and trending creative themes.`;
}

export async function fetchNewPrompts(currentUser, count) {
    console.log('Fetching new prompts...');
    let fetchedPrompts = [];

    // 1. Fetch prompts from followed users
    if (currentUser) {
        try {
            const { projects } = await fetchFollowingProjects(currentUser, count);
            if (projects && projects.length > 0) {
                const promptsFromFollowing = projects
                    .map(p => {
                        if (p.site && p.site.prompt && p.site.prompt.text && p.project && p.project.created_by) {
                            return {
                                prompt: p.site.prompt.text,
                                author: {
                                    username: p.project.created_by.username,
                                    avatar_url: p.project.created_by.avatar_url || `https://images.websim.com/avatar/${p.project.created_by.username}`
                                }
                            };
                        }
                        return null;
                    })
                    .filter(p => p !== null && p.prompt.trim() !== '');
                
                fetchedPrompts.push(...promptsFromFollowing);
                console.log(`Fetched ${promptsFromFollowing.length} prompts from followed users.`);
            }
        } catch (e) {
            console.error("Error fetching prompts from following:", e);
        }
    }

    // 2. If not enough, generate more
    const needed = Math.max(0, count - fetchedPrompts.length);
    if (needed > 0) {
        console.log(`Not enough prompts from following, generating ${needed} more.`);
        try {
            const userInterestSummary = await getUserInterests(currentUser);
            
            const completion = await websim.chat.completions.create({
                messages: [{
                    role: 'system',
                    content: `You are a creative prompt generator for an AI image model. The images will be used as seamless textures for blocks in a Tetris-like game.
                    ${userInterestSummary}
                    Based on this, generate ${needed} unique and diverse prompts for visually stunning textures. The prompts should be imaginative, ranging from natural patterns (wood, stone, fire) to futuristic sci-fi materials, abstract art, and magical surfaces. Also, introduce some related but new concepts to keep the game visually interesting.
                    Focus on pattern and texture descriptions.
                    Respond with a JSON object following this schema: { "prompts": ["prompt1", "prompt2", ...] }`,
                }, {
                    role: 'user',
                    content: `Generate ${needed} texture prompts.`,
                }],
                json: true,
            });

            const result = JSON.parse(completion.content);
            if (result.prompts && Array.isArray(result.prompts)) {
                const generatedPrompts = result.prompts.map(p => ({ prompt: p, author: null }));
                fetchedPrompts.push(...generatedPrompts);
                console.log(`Generated ${generatedPrompts.length} new prompts.`);
            }
        } catch (error) {
            console.error('Error fetching generated prompts:', error);
            // Add some fallback prompts
            const fallbackPrompts = [
                "glowing magical runes carved in ancient stone",
                "molten lava with cooling obsidian cracks, seamless texture",
                "a circuit board with pulsating neon lights",
                "dragon scales, iridescent and shimmering",
                "a cross-section of a geode with sparkling crystals"
            ].slice(0, needed).map(p => ({ prompt: p, author: null }));
            fetchedPrompts.push(...fallbackPrompts);
        }
    }
    
    // 3. Shuffle to mix them up
    for (let i = fetchedPrompts.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [fetchedPrompts[i], fetchedPrompts[j]] = [fetchedPrompts[j], fetchedPrompts[i]];
    }

    // Ensure we don't exceed the requested count
    return fetchedPrompts.slice(0, count);
}

export async function fetchFollowingProjects(currentUser, count, afterCursor = null) {
    if (!currentUser) return { projects: [], meta: null };
    try {
        console.log(`Fetching projects from users followed by @${currentUser.username}...`);
        const url = `/api/v1/users/${currentUser.username}/following/projects?first=${count}&posted=true&sort_by=updated_at${afterCursor ? `&after=${afterCursor}` : ''}`;
        const response = await fetch(url);
        if (!response.ok) {
            console.error(`Failed to fetch following projects: ${response.status} ${response.statusText}`);
            return { projects: [], meta: null };
        }
        const data = await response.json();
        if (data.projects && data.projects.data) {
            console.log(`Fetched ${data.projects.data.length} projects from followed users.`);
            return { projects: data.projects.data, meta: data.projects.meta };
        }
        return { projects: [], meta: null };
    } catch (error) {
        console.error('Error fetching following projects:', error);
        return { projects: [], meta: null };
    }
}

export async function generateImage(prompt) {
    try {
        console.log(`Generating texture for prompt: "${prompt}"`);
        const result = await websim.imageGen({
            prompt: `${prompt}, seamless texture, pattern, vibrant, detailed, 4k`,
            aspect_ratio: '1:1'
        });
        return result.url;
    } catch (error) {
        console.error('Error generating image:', error);
        return 'https://images.websim.com/default-texture.png'; // Return a fallback URL
    }
}

export async function generateRewardBlockFromBoard(imageDataUrl) {
    try {
        console.log("Generating reward block from board image...");
        const completion = await websim.chat.completions.create({
            messages: [
                {
                    role: "system",
                    content: `You are an AI assistant that designs unique Tetris block visuals.
Based on the provided composite image of textures from a game, create a concise textual prompt for a *new, single, unique Tetris block texture*.
The new texture should be inspired by the themes, colors, and patterns in the input image but should be a novel design suitable for a single Tetris piece.
Focus on visual description for an image generation model.
Respond directly with JSON, following this JSON schema, and no other text:
{ "block_prompt": "description for a new block texture, e.g., 'swirling galaxy inside a crystal cube' or 'glowing lava rock with ancient runes'" }`
                },
                {
                    role: "user",
                    content: [
                        { type: "text", text: "Analyze this composite image and generate a prompt for a new Tetris block texture." },
                        { type: "image_url", image_url: { url: imageDataUrl } },
                    ],
                }
            ],
            json: true,
        });

        const result = JSON.parse(completion.content);
        if (result && result.block_prompt) {
            console.log(`Generated reward block prompt: "${result.block_prompt}"`);
            const imageResult = await websim.imageGen({
                prompt: `${result.block_prompt}, detailed texture for a single game block, vibrant, high resolution, isolated design`,
                aspect_ratio: "1:1"
            });
            return imageResult.url;
        } else {
            console.error("Failed to get a valid block_prompt from AI for reward.", result);
            return null;
        }
    } catch (error) {
        console.error('Error generating reward block:', error);
        return null;
    }
}