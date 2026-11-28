import initialState from "./initialState";

export default function homeReducer(state = initialState, action) {
    if (action.type === "homeSetMessage") {
        return { ...state, message: action.data.message };
    }
    return state;
}
