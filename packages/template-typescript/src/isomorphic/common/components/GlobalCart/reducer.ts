import initialState from "./initialState";

export default function globalCartReducer(state = initialState, action) {
    switch (action.type) {
        case "globalCartAdd":
            return { ...state, count: state.count + 1 };
        default:
            return state;
    }
}
