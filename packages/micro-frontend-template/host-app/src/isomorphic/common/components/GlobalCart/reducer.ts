import initialState from "./initialState";

export default function globalCartReducer(state = initialState, action) {
    if (action.type === "globalCartAdd") {
        return { ...state, count: state.count + 1 };
    }
    return state;
}
